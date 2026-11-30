import { describe, it, expect, vi } from "vitest";
import {
  validateTestDatabaseEnv,
  verifyTestDatabaseClient,
  assertVerifiedTestClient,
  type DbGuardEnv,
  type GuardQueryableClient,
} from "@/lib/testing/db-guard";

describe("Fail-Closed Database Safety Guard (Stage 1A)", () => {
  const validEnv: DbGuardEnv = {
    TEST_DATABASE_URL:
      "postgresql://scamfy_test_role:local_pw@127.0.0.1:55432/scamfy_integration_test?schema=public",
    DATABASE_URL:
      "postgresql://app_user:secret@pooled.db.prisma.io:5432/postgres?sslmode=require",
    SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS: "true",
    SCAMFY_TEST_DB_NAME: "scamfy_integration_test",
    SCAMFY_TEST_DB_ROLE: "scamfy_test_role",
    SCAMFY_TEST_DB_SENTINEL: "scamfy-isolated-pg17-test-v1",
  };

  function createMockClient(overrides?: {
    identity?: { current_database: string; current_user: string; server_addr: string | null }[];
    sentinel?: { sentinel_token: string }[];
    throwOnIdentity?: Error;
    throwOnSentinel?: Error;
  }): { client: GuardQueryableClient; calls: string[] } {
    const calls: string[] = [];
    const queryFn = vi.fn(async (query: string) => {
      calls.push(query);
      if (query.includes("current_database()")) {
        if (overrides?.throwOnIdentity) throw overrides.throwOnIdentity;
        return overrides?.identity ?? [
          {
            current_database: "scamfy_integration_test",
            current_user: "scamfy_test_role",
            server_addr: "127.0.0.1/32",
          },
        ];
      }
      if (query.includes("_scamfy_test_instance_sentinel")) {
        if (overrides?.throwOnSentinel) throw overrides.throwOnSentinel;
        return overrides?.sentinel ?? [
          { sentinel_token: "scamfy-isolated-pg17-test-v1" },
        ];
      }
      throw new Error(`Unexpected query: ${query}`);
    });
    const client: GuardQueryableClient = {
      $queryRawUnsafe: queryFn as unknown as GuardQueryableClient["$queryRawUnsafe"],
    };
    return { client, calls };
  }

  it("rejects missing TEST_DATABASE_URL without falling back to DATABASE_URL", () => {
    expect(() =>
      validateTestDatabaseEnv({
        ...validEnv,
        TEST_DATABASE_URL: undefined,
      })
    ).toThrow(/TEST_DATABASE_URL is missing/i);
  });

  it("rejects missing SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS authorization flag", () => {
    expect(() =>
      validateTestDatabaseEnv({
        ...validEnv,
        SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS: undefined,
      })
    ).toThrow(/SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS/i);
  });

  it("rejects accidental fallback or identical target to DATABASE_URL", () => {
    expect(() =>
      validateTestDatabaseEnv({
        ...validEnv,
        DATABASE_URL: validEnv.TEST_DATABASE_URL,
      })
    ).toThrow(/distinct from application DATABASE_URL/i);
  });

  it("rejects remote/production database URLs such as pooled.db.prisma.io", () => {
    expect(() =>
      validateTestDatabaseEnv({
        ...validEnv,
        TEST_DATABASE_URL:
          "postgresql://scamfy_test_role:pw@pooled.db.prisma.io:5432/scamfy_integration_test",
      })
    ).toThrow(/forbidden remote database host/i);
  });

  it("rejects malformed TEST_DATABASE_URL", () => {
    expect(() =>
      validateTestDatabaseEnv({
        ...validEnv,
        TEST_DATABASE_URL: "not-a-valid-url",
      })
    ).toThrow(/malformed/i);
  });

  it("rejects incorrect connected database identity and runs no destructive queries", async () => {
    const { client, calls } = createMockClient({
      identity: [
        {
          current_database: "postgres",
          current_user: "scamfy_test_role",
          server_addr: "127.0.0.1/32",
        },
      ],
    });

    await expect(verifyTestDatabaseClient(client, validEnv)).rejects.toThrow(
      /does not match expected 'scamfy_integration_test'/i
    );
    expect(calls.some((q) => /TRUNCATE|DELETE/i.test(q))).toBe(false);
    expect(() => assertVerifiedTestClient(client)).toThrow(/unverified or mismatched/i);
  });

  it("rejects incorrect connected database role", async () => {
    const { client } = createMockClient({
      identity: [
        {
          current_database: "scamfy_integration_test",
          current_user: "postgres",
          server_addr: "127.0.0.1/32",
        },
      ],
    });

    await expect(verifyTestDatabaseClient(client, validEnv)).rejects.toThrow(
      /does not match expected 'scamfy_test_role'/i
    );
  });

  it("rejects missing or mismatched test-instance sentinel", async () => {
    const { client: missingClient } = createMockClient({
      throwOnSentinel: new Error('relation "scamfy_test_meta._scamfy_test_instance_sentinel" does not exist'),
    });
    await expect(verifyTestDatabaseClient(missingClient, validEnv)).rejects.toThrow(
      /sentinel/i
    );

    const { client: wrongTokenClient } = createMockClient({
      sentinel: [{ sentinel_token: "wrong-token" }],
    });
    await expect(verifyTestDatabaseClient(wrongTokenClient, validEnv)).rejects.toThrow(
      /sentinel/i
    );
  });

  it("rejects unreachable database cleanly", async () => {
    const { client } = createMockClient({
      throwOnIdentity: new Error("ECONNREFUSED 127.0.0.1:55432"),
    });
    await expect(verifyTestDatabaseClient(client, validEnv)).rejects.toThrow(
      /Failed to query database identity/i
    );
  });

  it("rejects database client mismatch when an unverified client is passed to assertVerifiedTestClient", async () => {
    const { client: verified } = createMockClient();
    const { client: unverifiedOther } = createMockClient();

    await verifyTestDatabaseClient(verified, validEnv);
    expect(() => assertVerifiedTestClient(verified, validEnv)).not.toThrow();
    expect(() => assertVerifiedTestClient(unverifiedOther, validEnv)).toThrow(
      /unverified or mismatched/i
    );
  });

  it("accepts valid isolated local test configuration and registers verified client", async () => {
    const { client, calls } = createMockClient();
    const result = await verifyTestDatabaseClient(client, validEnv);

    expect(result.database).toBe("scamfy_integration_test");
    expect(result.role).toBe("scamfy_test_role");
    expect(result.port).toBe(55432);
    expect(calls.length).toBe(2);
    expect(() => assertVerifiedTestClient(client, validEnv)).not.toThrow();
  });
});
