import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRedirect = vi.fn();
let mockUserId: string | null = null;

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({
    userId: mockUserId,
  })),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    mockRedirect(url);
    throw new Error(`REDIRECT:${url}`);
  },
  usePathname: () => "/cases",
}));

vi.mock("@/components/shared/site-header", () => ({
  SiteHeader: () => null,
}));

vi.mock("@/components/shared/site-footer", () => ({
  SiteFooter: () => null,
}));

import CasesPage from "@/app/cases/page";

describe("/cases Server-Side Authorization Boundary", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockUserId = null;
  });

  it("redirects unauthenticated visitor to /sign-in?redirect_url=/cases before private content renders", async () => {
    mockUserId = null;
    await expect(CasesPage()).rejects.toThrow("REDIRECT:/sign-in?redirect_url=/cases");
    expect(mockRedirect).toHaveBeenCalledWith("/sign-in?redirect_url=/cases");
  });

  it("allows access and renders cases workspace when user is authenticated with Clerk", async () => {
    mockUserId = "clerk_authenticated_victim_456";
    const result = await CasesPage();
    expect(result).toBeDefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
