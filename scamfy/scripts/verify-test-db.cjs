/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

/**
 * Loads and executes lib/testing/db-guard.ts using the project's pinned TypeScript
 * compiler and @prisma/client without unpinned runtime downloads (e.g. npx tsx)
 * and without any fail-open fallback.
 */
async function main() {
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

  const { createVerifiedTestPrismaClient } = guardModule.exports;
  if (typeof createVerifiedTestPrismaClient !== "function") {
    throw new Error("DB Guard Blocked: createVerifiedTestPrismaClient export missing.");
  }

  const client = await createVerifiedTestPrismaClient(process.env);
  try {
    await client.$disconnect();
  } catch {
    // Ignore disconnect cleanup errors after verification succeeded
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : "DB Guard Blocked: Unknown verification error.";
  console.error(message);
  process.exit(1);
});
