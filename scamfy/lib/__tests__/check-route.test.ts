import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/check/route";
import { NextRequest } from "next/server";

describe("Scam Check BFF Route (/api/check)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects missing or empty text payload with status 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "" }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toBe("ValidationError");
    expect(data.message).toContain("at least 3 characters");
  });

  it("rejects oversized text payload with status 400", async () => {
    const hugeText = "a".repeat(10001);
    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: hugeText }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toBe("ValidationError");
    expect(data.message).toContain("cannot exceed 10,000 characters");
  });

  it("handles upstream FastAPI failure by returning 503 error", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Connection refused"));

    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "Suspicious message text that cannot reach backend" }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.99" },
    });

    const res = await POST(req);
    expect(res.status).toBe(503);

    const data = await res.json();
    expect(data.error).toBe("AnalysisServiceUnavailable");
    expect(data.message).toContain("temporarily unavailable");
  });

  it("handles invalid response schema from upstream service by returning 503", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        // missing required fields such as overall_risk, extracted_entities, etc.
        invalid: true,
      }),
    });

    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "Suspicious message text checking schema validation" }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.98" },
    });

    const res = await POST(req);
    expect(res.status).toBe(503);

    const data = await res.json();
    expect(data.error).toBe("AnalysisServiceUnavailable");
  });

  it("handles malformed hybrid fields in upstream response by returning 503", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        overall_risk: "SAFE",
        confidence: "low",
        primary_category: "INFORMATIONAL",
        secondary_categories: [],
        signals: [],
        extracted_entities: {
          upi_ids: [],
          phone_numbers: [],
          urls: [],
          emails: [],
          bank_accounts: [],
          amounts: [],
          handles: [],
        },
        action_recommendations: [],
        model_metadata: {},
        psychological_tactics: [12345], // Malformed: should be string[]
      }),
    });

    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "Checking malformed hybrid field validation" }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.97" },
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error).toBe("AnalysisServiceUnavailable");
  });

  it("analyzes valid suspicious message and returns 200 with structured analysis payload", async () => {
    const { prisma } = await import("@/lib/prisma");
    const mockFastApiResponse = {
      overall_risk: "CRITICAL",
      confidence: "high",
      primary_category: "UTILITY_ELECTRICITY_FRAUD",
      secondary_categories: [],
      signals: [
        {
          id: "RULE-ELECTRICITY-DISCONNECTION",
          name: "Urgent Electricity Disconnection Threat",
          description: "Official providers never disconnect via SMS",
          severity: "CRITICAL",
          evidence: "disconnected tonight",
        },
      ],
      extracted_entities: {
        upi_ids: [],
        phone_numbers: ["9876543210"],
        urls: [],
        emails: [],
        bank_accounts: [],
        amounts: [],
        handles: [],
      },
      psychological_tactics: ["Artificial Urgency", "Panic Induction"],
      missing_evidence: ["Official stamped utility bill notice"],
      synthesis_summary: "Classic electricity bill disconnection scam using artificial panic.",
      action_recommendations: ["Do not call the mobile number."],
      model_metadata: { engine: "hybrid-deterministic-nemotron-v1" },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockFastApiResponse,
    });

    const mockSavedRecord = {
      id: "mock-check-id-1234",
      userId: null,
      inputHash: "hash123",
      overallRisk: "CRITICAL",
      primaryCategory: "UTILITY_ELECTRICITY_FRAUD",
      secondaryCategories: [],
      signals: mockFastApiResponse.signals,
      extractedEntities: mockFastApiResponse.extracted_entities,
      modelMetadata: mockFastApiResponse.model_metadata,
      actionRecommendations: mockFastApiResponse.action_recommendations,
      createdAt: new Date("2026-09-26T10:00:00.000Z"),
    };

    vi.spyOn(prisma.scamCheck, "create").mockResolvedValueOnce(mockSavedRecord as never);

    const sampleMessage =
      "Dear customer, your electricity bill is unpaid. Power will be disconnected tonight. Call officer at 9876543210.";
    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: sampleMessage }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.id).toBe("mock-check-id-1234");
    expect(data.overall_risk).toBe("CRITICAL");
    expect(data.primary_category).toBe("UTILITY_ELECTRICITY_FRAUD");
    expect(data.signals.length).toBeGreaterThanOrEqual(1);
    expect(data.extracted_entities.phone_numbers).toContain("9876543210");
    expect(data.psychological_tactics).toContain("Artificial Urgency");
    expect(data.missing_evidence).toContain("Official stamped utility bill notice");
    expect(data.synthesis_summary).toBe(
      "Classic electricity bill disconnection scam using artificial panic."
    );
    expect(data.action_recommendations.length).toBeGreaterThanOrEqual(1);
    expect(data.created_at).toBe("2026-09-26T10:00:00.000Z");
  });

  it("enforces rate limiting by returning 429 when threshold is exceeded", async () => {
    const { prisma } = await import("@/lib/prisma");
    vi.spyOn(prisma.scamCheck, "create").mockResolvedValue({
      id: "mock-check-id-rate-limit",
      createdAt: new Date("2026-09-26T10:00:00.000Z"),
    } as never);

    const testIp = "192.168.100.50";
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        overall_risk: "SAFE",
        confidence: "low",
        primary_category: "INFORMATIONAL",
        secondary_categories: [],
        signals: [],
        extracted_entities: {
          upi_ids: [],
          phone_numbers: [],
          urls: [],
          emails: [],
          bank_accounts: [],
          amounts: [],
          handles: [],
        },
        action_recommendations: [],
        model_metadata: {},
      }),
    });

    // Make 30 requests
    for (let i = 0; i < 30; i++) {
      const req = new NextRequest("http://localhost:3000/api/check", {
        method: "POST",
        body: JSON.stringify({ text: `Message check iteration ${i}` }),
        headers: { "Content-Type": "application/json", "x-forwarded-for": testIp },
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
    }

    // 31st request should trigger 429
    const blockedReq = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "Message check rate limited request" }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": testIp },
    });
    const blockedRes = await POST(blockedReq);
    expect(blockedRes.status).toBe(429);

    const blockedData = await blockedRes.json();
    expect(blockedData.error).toBe("RateLimitExceeded");
    expect(blockedRes.headers.get("Retry-After")).toBe("60");
  });

  it("returns 500 PersistenceError when database insert fails", async () => {
    const { prisma } = await import("@/lib/prisma");
    vi.spyOn(prisma.scamCheck, "create").mockRejectedValueOnce(new Error("DB Connection Error"));

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        overall_risk: "SAFE",
        confidence: "low",
        primary_category: "INFORMATIONAL",
        secondary_categories: [],
        signals: [],
        extracted_entities: {
          upi_ids: [],
          phone_numbers: [],
          urls: [],
          emails: [],
          bank_accounts: [],
          amounts: [],
          handles: [],
        },
        action_recommendations: [],
        model_metadata: {},
      }),
    });

    const req = new NextRequest("http://localhost:3000/api/check", {
      method: "POST",
      body: JSON.stringify({ text: "Valid test message for persistence failure" }),
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.200" },
    });

    const res = await POST(req);
    expect(res.status).toBe(500);

    const data = await res.json();
    expect(data.error).toBe("PersistenceError");
    expect(data.message).toContain("Unable to record");
  });

  describe("Server-Authoritative User Attribution & Anonymous Checks", () => {
    it("persists authenticated user ID in scamCheck.userId when session exists", async () => {
      const authModule = await import("@/lib/auth");
      vi.spyOn(authModule, "getAuthSession").mockResolvedValueOnce({
        userId: "internal-db-user-id-999",
        clerkUserId: "clerk_user_999",
        role: "student_user",
        email: "student@example.com",
      });

      const { prisma } = await import("@/lib/prisma");
      const createSpy = vi.spyOn(prisma.scamCheck, "create").mockResolvedValueOnce({
        id: "check-1",
        createdAt: new Date(),
      } as never);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          overall_risk: "SAFE",
          confidence: "low",
          primary_category: "INFORMATIONAL",
          secondary_categories: [],
          signals: [],
          extracted_entities: {
            upi_ids: [],
            phone_numbers: [],
            urls: [],
            emails: [],
            bank_accounts: [],
            amounts: [],
            handles: [],
          },
          action_recommendations: [],
          model_metadata: {},
        }),
      });

      const req = new NextRequest("http://localhost:3000/api/check", {
        method: "POST",
        body: JSON.stringify({ text: "Checking message with authenticated user" }),
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.201" },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "internal-db-user-id-999",
          }),
        })
      );
    });

    it("persists null in scamCheck.userId for anonymous checks", async () => {
      const authModule = await import("@/lib/auth");
      vi.spyOn(authModule, "getAuthSession").mockResolvedValueOnce(null);

      const { prisma } = await import("@/lib/prisma");
      const createSpy = vi.spyOn(prisma.scamCheck, "create").mockResolvedValueOnce({
        id: "check-2",
        createdAt: new Date(),
      } as never);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          overall_risk: "SAFE",
          confidence: "low",
          primary_category: "INFORMATIONAL",
          secondary_categories: [],
          signals: [],
          extracted_entities: {
            upi_ids: [],
            phone_numbers: [],
            urls: [],
            emails: [],
            bank_accounts: [],
            amounts: [],
            handles: [],
          },
          action_recommendations: [],
          model_metadata: {},
        }),
      });

      const req = new NextRequest("http://localhost:3000/api/check", {
        method: "POST",
        body: JSON.stringify({ text: "Checking message anonymously" }),
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.202" },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: null,
          }),
        })
      );
    });

    it("ignores untrusted client-supplied userId in request body and persists session userId or null", async () => {
      const authModule = await import("@/lib/auth");
      vi.spyOn(authModule, "getAuthSession").mockResolvedValueOnce(null);

      const { prisma } = await import("@/lib/prisma");
      const createSpy = vi.spyOn(prisma.scamCheck, "create").mockResolvedValueOnce({
        id: "check-3",
        createdAt: new Date(),
      } as never);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          overall_risk: "SAFE",
          confidence: "low",
          primary_category: "INFORMATIONAL",
          secondary_categories: [],
          signals: [],
          extracted_entities: {
            upi_ids: [],
            phone_numbers: [],
            urls: [],
            emails: [],
            bank_accounts: [],
            amounts: [],
            handles: [],
          },
          action_recommendations: [],
          model_metadata: {},
        }),
      });

      const req = new NextRequest("http://localhost:3000/api/check", {
        method: "POST",
        body: JSON.stringify({
          text: "Checking message with spoofed body payload",
          userId: "attacker-spoofed-user-id",
        }),
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.203" },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: null,
          }),
        })
      );
    });
  });
});

