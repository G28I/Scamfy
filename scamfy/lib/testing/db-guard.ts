import { PrismaClient } from "@prisma/client";

export interface DbGuardEnv {
  readonly [key: string]: string | undefined;
  readonly TEST_DATABASE_URL?: string;
  readonly DATABASE_URL?: string;
  readonly SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS?: string;
  readonly SCAMFY_TEST_DB_NAME?: string;
  readonly SCAMFY_TEST_DB_ROLE?: string;
  readonly SCAMFY_TEST_DB_SENTINEL?: string;
  readonly SCAMFY_AUTHORIZED_TEST_DB_HOSTS?: string;
  readonly SCAMFY_ALLOW_DOCKER_BRIDGE_ADDR?: string;
}

export interface DbIdentityRow {
  readonly current_database: string;
  readonly current_user: string;
  readonly server_addr: string | null;
}

export interface DbSentinelRow {
  readonly sentinel_token: string;
}

export interface DbLockAcquireRow {
  readonly pid: number;
  readonly locked: boolean;
}

export interface DbLockVerifyRow {
  readonly current_database: string;
  readonly current_user: string;
  readonly pid: number;
  readonly still_holds_lock: boolean;
}

export interface GuardQueryableClient {
  $queryRawUnsafe<T = unknown>(query: string): Promise<T>;
  $disconnect?: () => Promise<void>;
}

export interface VerifiedTestDbResult<TClient extends GuardQueryableClient = GuardQueryableClient> {
  readonly client: TClient;
  readonly database: string;
  readonly role: string;
  readonly serverAddr: string | null;
  readonly host: string;
  readonly port: number;
}

interface VerifiedClientState {
  readonly testUrl: string;
  readonly database: string;
  readonly role: string;
  readonly sentinel: string;
  lockClient?: GuardQueryableClient;
  lockedBackendPid?: number;
  ownsLockClient?: boolean;
}

const DEFAULT_TEST_DB_NAME = "scamfy_integration_test";
const DEFAULT_TEST_DB_ROLE = "scamfy_test_role";
const DEFAULT_TEST_DB_SENTINEL = "scamfy-isolated-pg17-test-v1";
export const INTEGRATION_ADVISORY_LOCK_KEY = 847291042;

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const FORBIDDEN_REMOTE_HOST_SUFFIXES = [
  ".prisma.io",
  ".neon.tech",
  ".supabase.co",
  ".rds.amazonaws.com",
  ".render.com",
  ".railway.app",
];

// WeakMap binding verified Prisma client instances to their live verification & lock state.
const verifiedTestClients = new WeakMap<object, VerifiedClientState>();

/**
 * Redacts any PostgreSQL credentials or URLs from raw error messages before rethrowing.
 */
function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Unknown database error";
  return raw.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "postgresql://<REDACTED>");
}

/**
 * Returns a copy of a PostgreSQL URL pinned to connection_limit=1 for dedicated physical lock ownership.
 */
export function withSingleConnectionLimit(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.searchParams.set("connection_limit", "1");
  return url.toString();
}

/**
 * Checks whether an IPv4/IPv6 server address returned by inet_server_addr()
 * is a loopback address or an authorized private Docker bridge address.
 */
function isSafeServerAddr(addr: string | null, allowPrivateDockerAddr: boolean): boolean {
  if (addr === null) {
    return true;
  }
  const ip = addr.split("/")[0]?.trim() ?? "";
  if (ip === "127.0.0.1" || ip === "::1") {
    return true;
  }
  if (!allowPrivateDockerAddr) {
    return false;
  }
  if (ip.startsWith("10.") || ip.startsWith("192.168.")) {
    return true;
  }
  if (ip.startsWith("172.")) {
    const secondOctet = Number.parseInt(ip.split(".")[1] ?? "", 10);
    return secondOctet >= 16 && secondOctet <= 31;
  }
  return false;
}

/**
 * Parses and validates a PostgreSQL connection URL without logging or exposing credentials.
 */
export function parsePostgresUrl(rawUrl: string | undefined, label: string): URL {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    throw new Error(`DB Guard Blocked: ${label} is missing or empty.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`DB Guard Blocked: ${label} is malformed and cannot be parsed.`);
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`DB Guard Blocked: ${label} must use postgresql:// or postgres:// protocol.`);
  }

  if (!parsed.hostname) {
    throw new Error(`DB Guard Blocked: ${label} does not specify a hostname.`);
  }

  return parsed;
}

/**
 * Validates environment variables and URL isolation before any database connection is opened.
 */
export function validateTestDatabaseEnv(env: DbGuardEnv = process.env): {
  readonly testUrl: string;
  readonly parsedTestUrl: URL;
  readonly expectedDbName: string;
  readonly expectedRole: string;
  readonly expectedSentinel: string;
  readonly isDockerAuthorizedHost: boolean;
} {
  if (env.SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS !== "true") {
    throw new Error(
      "DB Guard Blocked: SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS must be explicitly set to 'true'."
    );
  }

  const testUrl = env.TEST_DATABASE_URL?.trim();
  const parsedTestUrl = parsePostgresUrl(testUrl, "TEST_DATABASE_URL");
  const testHost = parsedTestUrl.hostname.toLowerCase();
  const testPort = parsedTestUrl.port || "5432";
  const testDbFromUrl = parsedTestUrl.pathname.replace(/^\//, "");

  if (FORBIDDEN_REMOTE_HOST_SUFFIXES.some((suffix) => testHost === suffix.slice(1) || testHost.endsWith(suffix))) {
    throw new Error(
      `DB Guard Blocked: TEST_DATABASE_URL points to forbidden remote database host '${testHost}'.`
    );
  }

  const authorizedExtraHosts = new Set(
    (env.SCAMFY_AUTHORIZED_TEST_DB_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
  );

  const isLoopback = LOOPBACK_HOSTS.has(testHost);
  const isDockerAuthorizedHost =
    authorizedExtraHosts.has(testHost) || env.SCAMFY_ALLOW_DOCKER_BRIDGE_ADDR === "true";
  if (!isLoopback && !authorizedExtraHosts.has(testHost)) {
    throw new Error(
      `DB Guard Blocked: TEST_DATABASE_URL host '${testHost}' is not an authorized local or test container host.`
    );
  }

  if (env.DATABASE_URL && env.DATABASE_URL.trim().length > 0) {
    const parsedAppUrl = parsePostgresUrl(env.DATABASE_URL, "DATABASE_URL");
    const appHost = parsedAppUrl.hostname.toLowerCase();
    const appPort = parsedAppUrl.port || "5432";
    const appDb = parsedAppUrl.pathname.replace(/^\//, "");

    if (
      testUrl === env.DATABASE_URL.trim() ||
      (testHost === appHost && testPort === appPort && testDbFromUrl === appDb)
    ) {
      throw new Error(
        "DB Guard Blocked: TEST_DATABASE_URL must be strictly distinct from application DATABASE_URL."
      );
    }
  }

  const expectedDbName = (env.SCAMFY_TEST_DB_NAME || DEFAULT_TEST_DB_NAME).trim();
  const expectedRole = (env.SCAMFY_TEST_DB_ROLE || DEFAULT_TEST_DB_ROLE).trim();
  const expectedSentinel = (env.SCAMFY_TEST_DB_SENTINEL || DEFAULT_TEST_DB_SENTINEL).trim();

  if (testDbFromUrl !== expectedDbName) {
    throw new Error(
      `DB Guard Blocked: TEST_DATABASE_URL database '${testDbFromUrl}' does not match expected '${expectedDbName}'.`
    );
  }

  const urlUser = decodeURIComponent(parsedTestUrl.username || "");
  if (urlUser !== expectedRole) {
    throw new Error(
      `DB Guard Blocked: TEST_DATABASE_URL role '${urlUser}' does not match expected '${expectedRole}'.`
    );
  }

  return {
    testUrl: testUrl!,
    parsedTestUrl,
    expectedDbName,
    expectedRole,
    expectedSentinel,
    isDockerAuthorizedHost,
  };
}

/**
 * Executes live identity, role, network locality, and sentinel checks on the given client.
 */
async function queryAndValidateLiveIdentity(
  client: GuardQueryableClient,
  env: DbGuardEnv
): Promise<{
  readonly testUrl: string;
  readonly parsedTestUrl: URL;
  readonly identity: DbIdentityRow;
  readonly sentinel: string;
}> {
  const {
    testUrl,
    parsedTestUrl,
    expectedDbName,
    expectedRole,
    expectedSentinel,
    isDockerAuthorizedHost,
  } = validateTestDatabaseEnv(env);

  let identityRows: DbIdentityRow[];
  try {
    identityRows = await client.$queryRawUnsafe<DbIdentityRow[]>(
      "SELECT current_database() AS current_database, current_user AS current_user, inet_server_addr()::text AS server_addr;"
    );
  } catch (err) {
    throw new Error(`DB Guard Blocked: Failed to query database identity (${sanitizeErrorMessage(err)}).`);
  }

  const identity = identityRows[0];
  if (!identity) {
    throw new Error("DB Guard Blocked: Database identity query returned no rows.");
  }

  if (identity.current_database !== expectedDbName) {
    throw new Error(
      `DB Guard Blocked: Connected database '${identity.current_database}' does not match expected '${expectedDbName}'.`
    );
  }

  if (identity.current_user !== expectedRole) {
    throw new Error(
      `DB Guard Blocked: Connected role '${identity.current_user}' does not match expected '${expectedRole}'.`
    );
  }

  if (!isSafeServerAddr(identity.server_addr, isDockerAuthorizedHost)) {
    throw new Error(
      `DB Guard Blocked: Connected server address '${identity.server_addr}' is outside authorized test network bounds.`
    );
  }

  let sentinelRows: DbSentinelRow[];
  try {
    sentinelRows = await client.$queryRawUnsafe<DbSentinelRow[]>(
      "SELECT sentinel_token FROM scamfy_test_meta._scamfy_test_instance_sentinel WHERE id = 1;"
    );
  } catch {
    throw new Error(
      "DB Guard Blocked: Missing or unreadable scamfy_test_meta._scamfy_test_instance_sentinel table."
    );
  }

  const sentinel = sentinelRows[0]?.sentinel_token;
  if (!sentinel || sentinel !== expectedSentinel) {
    throw new Error(
      "DB Guard Blocked: Test-instance identity sentinel is missing or does not match expected token."
    );
  }

  return { testUrl, parsedTestUrl, identity, sentinel };
}

/**
 * Verifies live database identity, role, network locality, and provisioned sentinel
 * against an explicit client instance, preserving any attached lock state.
 */
export async function verifyTestDatabaseClient<TClient extends GuardQueryableClient>(
  client: TClient,
  env: DbGuardEnv = process.env
): Promise<VerifiedTestDbResult<TClient>> {
  const { testUrl, parsedTestUrl, identity, sentinel } = await queryAndValidateLiveIdentity(client, env);
  const existing = verifiedTestClients.get(client);

  verifiedTestClients.set(client, {
    ...existing,
    testUrl,
    database: identity.current_database,
    role: identity.current_user,
    sentinel,
  });

  return {
    client,
    database: identity.current_database,
    role: identity.current_user,
    serverAddr: identity.server_addr,
    host: parsedTestUrl.hostname,
    port: Number.parseInt(parsedTestUrl.port || "5432", 10),
  };
}

/**
 * Rejects environment mutations that invalidate a client's previously verified connection metadata.
 */
function assertEnvMatchesVerifiedState(state: VerifiedClientState, env: DbGuardEnv): void {
  const currentEnv = validateTestDatabaseEnv(env);
  if (
    currentEnv.testUrl !== state.testUrl ||
    currentEnv.expectedDbName !== state.database ||
    currentEnv.expectedRole !== state.role ||
    currentEnv.expectedSentinel !== state.sentinel
  ) {
    throw new Error(
      "DB Guard Blocked: Environment configuration changed after test client verification."
    );
  }
}

/**
 * Acquires a session-level PostgreSQL advisory lock on a dedicated single-connection
 * Prisma client (`connection_limit=1`) and pins its `pg_backend_pid()` to `testClient`.
 */
export async function acquireIntegrationTestLock(
  testClient: GuardQueryableClient,
  env: DbGuardEnv = process.env,
  timeoutMs = 15000,
  injectedLockClient?: GuardQueryableClient
): Promise<void> {
  const { testUrl } = validateTestDatabaseEnv(env);
  if (!verifiedTestClients.has(testClient)) {
    await verifyTestDatabaseClient(testClient, env);
  }

  const existingState = verifiedTestClients.get(testClient);
  if (!existingState) {
    throw new Error("DB Guard Blocked: Test client verification state missing.");
  }
  assertEnvMatchesVerifiedState(existingState, env);

  if (existingState.lockClient) {
    throw new Error(
      "DB Guard Blocked: Integration test advisory lock is already active on this client."
    );
  }

  const lockClient: GuardQueryableClient =
    injectedLockClient ??
    (new PrismaClient({
      datasources: { db: { url: withSingleConnectionLimit(testUrl) } },
      log: ["error"],
    }) as unknown as GuardQueryableClient);

  const ownsLockClient = !injectedLockClient;

  try {
    const lockValidation = await queryAndValidateLiveIdentity(lockClient, env);
    if (
      lockValidation.identity.current_database !== existingState.database ||
      lockValidation.identity.current_user !== existingState.role ||
      lockValidation.sentinel !== existingState.sentinel
    ) {
      throw new Error(
        "DB Guard Blocked: Advisory lock client identity does not match verified test client."
      );
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      let rows: DbLockAcquireRow[];
      try {
        rows = await lockClient.$queryRawUnsafe<DbLockAcquireRow[]>(
          `SELECT pg_backend_pid() AS pid, pg_try_advisory_lock(${INTEGRATION_ADVISORY_LOCK_KEY}) AS locked;`
        );
      } catch (err) {
        throw new Error(`DB Guard Blocked: Advisory lock query failed (${sanitizeErrorMessage(err)}).`);
      }

      const row = rows[0];
      if (row?.locked === true && typeof row.pid === "number") {
        const state = verifiedTestClients.get(testClient);
        if (!state) {
          throw new Error("DB Guard Blocked: Test client verification state lost.");
        }
        state.lockClient = lockClient;
        state.lockedBackendPid = row.pid;
        state.ownsLockClient = ownsLockClient;
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error(
      "DB Guard Blocked: Timed out waiting for cross-process PostgreSQL integration test advisory lock."
    );
  } catch (err) {
    if (ownsLockClient && lockClient.$disconnect) {
      await lockClient.$disconnect().catch(() => undefined);
    }
    throw err;
  }
}

/**
 * Releases the dedicated physical-connection PostgreSQL advisory lock and disconnects
 * the lock client cleanly.
 */
export async function releaseIntegrationTestLock(testClient: GuardQueryableClient | null | undefined): Promise<void> {
  if (!testClient) return;
  const state = verifiedTestClients.get(testClient);
  const lockClient = state?.lockClient;
  if (!lockClient) return;

  try {
    await lockClient
      .$queryRawUnsafe(`SELECT pg_advisory_unlock(${INTEGRATION_ADVISORY_LOCK_KEY});`)
      .catch(() => undefined);
  } finally {
    if (state.ownsLockClient && lockClient.$disconnect) {
      await lockClient.$disconnect().catch(() => undefined);
    }
    state.lockClient = undefined;
    state.lockedBackendPid = undefined;
  }
}

/**
 * Re-verifies LIVE database identity, role, sentinel, AND physical advisory lock ownership
 * (`pg_backend_pid()` + `pg_locks`) right before destructive fixture operations execute.
 */
export async function assertVerifiedTestClient(
  testClient: GuardQueryableClient | null | undefined,
  env: DbGuardEnv = process.env
): Promise<void> {
  const state = testClient ? verifiedTestClients.get(testClient) : undefined;
  if (!testClient || !state) {
    throw new Error(
      "DB Guard Blocked: Attempted destructive test operation with an unverified or mismatched Prisma client."
    );
  }

  // 0. Reject environment mutations since initial verification
  assertEnvMatchesVerifiedState(state, env);

  // 1. Live identity, role, network, and sentinel verification on testClient
  await queryAndValidateLiveIdentity(testClient, env);

  // 2. Live physical lock ownership verification on dedicated lockClient
  if (!state.lockClient || typeof state.lockedBackendPid !== "number") {
    throw new Error(
      "DB Guard Blocked: Destructive fixture cleanup requires an active integration test advisory lock."
    );
  }

  let lockRows: DbLockVerifyRow[];
  try {
    lockRows = await state.lockClient.$queryRawUnsafe<DbLockVerifyRow[]>(
      `SELECT current_database() AS current_database, current_user AS current_user, pg_backend_pid() AS pid, EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid() AND objid = ${INTEGRATION_ADVISORY_LOCK_KEY} AND granted = true) AS still_holds_lock;`
    );
  } catch (err) {
    if (state.ownsLockClient && state.lockClient.$disconnect) {
      await state.lockClient.$disconnect().catch(() => undefined);
    }
    state.lockClient = undefined;
    state.lockedBackendPid = undefined;
    throw new Error(
      `DB Guard Blocked: Advisory lock connection lost (${sanitizeErrorMessage(err)}).`
    );
  }

  const lockRow = lockRows[0];
  if (
    !lockRow ||
    lockRow.current_database !== state.database ||
    lockRow.current_user !== state.role ||
    lockRow.pid !== state.lockedBackendPid ||
    lockRow.still_holds_lock !== true
  ) {
    if (state.ownsLockClient && state.lockClient.$disconnect) {
      await state.lockClient.$disconnect().catch(() => undefined);
    }
    state.lockClient = undefined;
    state.lockedBackendPid = undefined;
    throw new Error(
      "DB Guard Blocked: Physical PostgreSQL advisory lock ownership was lost or reconnected."
    );
  }
}

/**
 * Creates a PrismaClient bound strictly to TEST_DATABASE_URL (never DATABASE_URL),
 * applies the SEC-06 AuditEvent append-only guard, and verifies live DB identity before returning.
 */
export async function createVerifiedTestPrismaClient(env: DbGuardEnv = process.env) {
  const { testUrl } = validateTestDatabaseEnv(env);

  const baseClient = new PrismaClient({
    datasources: {
      db: {
        url: testUrl,
      },
    },
    log: ["error"],
  });

  const extendedClient = baseClient.$extends({
    query: {
      auditEvent: {
        update() {
          throw new Error("AuditEvent is append-only: update operations are prohibited (SEC-06)");
        },
        updateMany() {
          throw new Error("AuditEvent is append-only: update operations are prohibited (SEC-06)");
        },
        delete() {
          throw new Error("AuditEvent is append-only: delete operations are prohibited (SEC-06)");
        },
        deleteMany() {
          throw new Error("AuditEvent is append-only: delete operations are prohibited (SEC-06)");
        },
        upsert() {
          throw new Error("AuditEvent is append-only: upsert operations are prohibited (SEC-06)");
        },
      },
    },
  });

  try {
    await verifyTestDatabaseClient(
      extendedClient as unknown as GuardQueryableClient,
      env
    );
  } catch (err) {
    await baseClient.$disconnect().catch(() => undefined);
    throw err;
  }

  return extendedClient;
}
