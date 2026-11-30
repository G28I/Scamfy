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
}

export interface DbIdentityRow {
  readonly current_database: string;
  readonly current_user: string;
  readonly server_addr: string | null;
}

export interface DbSentinelRow {
  readonly sentinel_token: string;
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

interface VerifiedClientMetadata {
  readonly testUrl: string;
  readonly database: string;
  readonly role: string;
  readonly sentinel: string;
}

const DEFAULT_TEST_DB_NAME = "scamfy_integration_test";
const DEFAULT_TEST_DB_ROLE = "scamfy_test_role";
const DEFAULT_TEST_DB_SENTINEL = "scamfy-isolated-pg17-test-v1";
const INTEGRATION_ADVISORY_LOCK_KEY = 847291042;

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const FORBIDDEN_REMOTE_HOST_SUFFIXES = [
  ".prisma.io",
  ".neon.tech",
  ".supabase.co",
  ".rds.amazonaws.com",
  ".render.com",
  ".railway.app",
];

// WeakMap binding verified Prisma client instances to their verified destination metadata.
const verifiedTestClients = new WeakMap<object, VerifiedClientMetadata>();

/**
 * Checks whether an IPv4/IPv6 server address returned by inet_server_addr()
 * is a loopback address or an authorized private Docker bridge address.
 */
function isSafeServerAddr(addr: string | null, allowPrivateDockerAddr: boolean): boolean {
  if (addr === null) {
    // Local Unix-domain socket connections return NULL for inet_server_addr()
    return true;
  }
  const ip = addr.split("/")[0]?.trim() ?? "";
  if (ip === "127.0.0.1" || ip === "::1") {
    return true;
  }
  if (!allowPrivateDockerAddr) {
    return false;
  }
  // RFC1918 private ranges for isolated Docker bridge networks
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
  const isDockerAuthorizedHost = authorizedExtraHosts.has(testHost);
  if (!isLoopback && !isDockerAuthorizedHost) {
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
 * Verifies live database identity, role, network locality, and provisioned sentinel
 * against an explicit client instance, registering it in verifiedTestClients on success.
 */
export async function verifyTestDatabaseClient<TClient extends GuardQueryableClient>(
  client: TClient,
  env: DbGuardEnv = process.env
): Promise<VerifiedTestDbResult<TClient>> {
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
    const msg = err instanceof Error ? err.message : "Unknown connection failure";
    throw new Error(`DB Guard Blocked: Failed to query database identity (${msg}).`);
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

  verifiedTestClients.set(client, {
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
 * Enforces that a client passed to destructive test cleanup has been verified by verifyTestDatabaseClient(),
 * AND matches the current authorized test environment metadata.
 */
export function assertVerifiedTestClient(
  client: object | null | undefined,
  env: DbGuardEnv = process.env
): void {
  const meta = client ? verifiedTestClients.get(client) : undefined;
  if (!client || !meta) {
    throw new Error(
      "DB Guard Blocked: Attempted destructive test operation with an unverified or mismatched Prisma client."
    );
  }
  const current = validateTestDatabaseEnv(env);
  if (
    meta.testUrl !== current.testUrl ||
    meta.database !== current.expectedDbName ||
    meta.role !== current.expectedRole ||
    meta.sentinel !== current.expectedSentinel
  ) {
    throw new Error(
      "DB Guard Blocked: Verified client metadata no longer matches current isolated test environment."
    );
  }
}

/**
 * Acquires a session-level PostgreSQL advisory lock to prevent concurrent integration test
 * processes from truncating shared fixtures simultaneously.
 */
export async function acquireIntegrationTestLock(
  client: GuardQueryableClient,
  timeoutMs = 15000
): Promise<void> {
  assertVerifiedTestClient(client);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const rows = await client.$queryRawUnsafe<{ locked: boolean }[]>(
      `SELECT pg_try_advisory_lock(${INTEGRATION_ADVISORY_LOCK_KEY}) AS locked;`
    );
    if (rows[0]?.locked === true) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(
    "DB Guard Blocked: Timed out waiting for cross-process PostgreSQL integration test advisory lock."
  );
}

/**
 * Releases the session-level PostgreSQL advisory lock acquired by acquireIntegrationTestLock().
 */
export async function releaseIntegrationTestLock(client: GuardQueryableClient): Promise<void> {
  await client.$queryRawUnsafe(
    `SELECT pg_advisory_unlock(${INTEGRATION_ADVISORY_LOCK_KEY});`
  ).catch(() => undefined);
}

/**
 * Creates a PrismaClient bound strictly to TEST_DATABASE_URL (never DATABASE_URL),
 * applies the SEC-06 AuditEvent append-only guard, and verifies DB identity before returning.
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
