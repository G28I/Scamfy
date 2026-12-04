/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { spawnSync } = require("node:child_process");

/**
 * Loads and executes lib/testing/db-guard.ts using the project's pinned TypeScript
 * compiler and @prisma/client without unpinned runtime downloads (e.g. npx tsx)
 * and without any fail-open fallback.
 *
 * When invoked with `--run-migrate`, acquires the shared PostgreSQL integration-test
 * advisory lock for the full duration of `npx prisma migrate deploy` so guarded
 * migrations and integration suites cannot run concurrently on the test database.
 */
async function main() {
  const runMigrate = process.argv.includes("--run-migrate");
  const scamfyRoot = path.resolve(__dirname, "..");
  const guardTsPath = path.join(scamfyRoot, "lib", "testing", "db-guard.ts");

  if (!fs.existsSync(guardTsPath)) {
    throw new Error("DB Guard Blocked: lib/testing/db-guard.ts not found.");
  }

  let ts;
  try {
    ts = require(require.resolve("typescript", { paths: [scamfyRoot] }));
  } catch {
    throw new Error("DB Guard Blocked: Project typescript dependency is missing.");
  }

  const source = fs.readFileSync(guardTsPath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      strict: true,
    },
    fileName: guardTsPath,
  });

  const guardModule = new Module(guardTsPath, module);
  guardModule.filename = guardTsPath;
  guardModule.paths = Module._nodeModulePaths(path.dirname(guardTsPath));
  guardModule._compile(compiled.outputText, guardTsPath);

  const {
    createVerifiedTestPrismaClient,
    acquireIntegrationTestLock,
    releaseIntegrationTestLock,
    assertVerifiedTestClient,
  } = guardModule.exports;
  if (
    typeof createVerifiedTestPrismaClient !== "function" ||
    typeof acquireIntegrationTestLock !== "function" ||
    typeof releaseIntegrationTestLock !== "function" ||
    typeof assertVerifiedTestClient !== "function"
  ) {
    throw new Error("DB Guard Blocked: Required db-guard exports missing.");
  }

  const client = await createVerifiedTestPrismaClient(process.env);
  let lockAcquired = false;
  try {
    if (runMigrate) {
      await acquireIntegrationTestLock(client, process.env, 15000);
      lockAcquired = true;
      await assertVerifiedTestClient(client, process.env);

      const migrateResult = spawnSync("npx", ["prisma", "migrate", "deploy"], {
        cwd: scamfyRoot,
        stdio: "inherit",
        shell: process.platform === "win32",
        env: {
          ...process.env,
          DATABASE_URL: process.env.TEST_DATABASE_URL,
        },
      });
      if (migrateResult.error) {
        throw new Error(`Migration failed to launch: ${migrateResult.error.message}`);
      }
      if (migrateResult.status !== 0) {
        throw new Error(`prisma migrate deploy exited with code ${migrateResult.status ?? 1}.`);
      }
    }
  } finally {
    if (lockAcquired) {
      await releaseIntegrationTestLock(client).catch(() => undefined);
    }
    await client.$disconnect().catch(() => undefined);
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : "DB Guard Blocked: Unknown verification error.";
  console.error(message);
  process.exit(1);
});
