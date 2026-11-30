import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";

export type { UserRole };

export interface AuthSession {
  userId: string;
  clerkUserId: string;
  email?: string | null;
  role: UserRole;
}

/**
 * Server-authoritative session adapter built on Clerk identity and PostgreSQL RBAC.
 *
 * Flow:
 * 1. Obtains authenticated Clerk user ID via Clerk's server-side auth().
 * 2. Queries PostgreSQL (prisma.user) by clerkUserId for the authoritative internal User record and role.
 * 3. Enforces database-authoritative role.
 *
 * CRITICAL SAFETY & RBAC INVARIANTS:
 * - Identity is established strictly via Clerk's server-side auth().
 * - Internal application role is established strictly via PostgreSQL.
 * - NEVER trusts client-controlled x-user-id or x-user-role headers.
 * - Fails closed if unauthenticated or if database lookup fails for privileged access.
 * - Privileged roles (moderator, college_admin) MUST be explicitly confirmed in the database.
 *
 * @param req - Optional incoming Next.js request
 * @returns AuthSession object with internal userId, clerkUserId, email, and authoritative role, or null if unauthenticated
 */
export async function getAuthSession(
  req?: NextRequest | Request
): Promise<AuthSession | null> {
  void req;
  let clerkUserId: string | null = null;

  try {
    const authState = await auth();
    clerkUserId = authState?.userId || null;
  } catch {
    // If auth() cannot resolve or is outside request context, fail closed
    return null;
  }

  if (!clerkUserId || typeof clerkUserId !== "string" || clerkUserId.trim().length === 0) {
    return null;
  }

  const normalizedClerkId = clerkUserId.trim();

  try {
    const user = await prisma.user.upsert({
      where: { clerkUserId: normalizedClerkId },
      update: {}, // Preserve existing user data and database role
      create: {
        clerkUserId: normalizedClerkId,
        role: UserRole.student_user, // Default unprivileged role
      },
      select: {
        id: true,
        clerkUserId: true,
        email: true,
        role: true,
      },
    });

    return {
      userId: user.id,
      clerkUserId: user.clerkUserId,
      email: user.email,
      role: user.role, // Authoritative role strictly from database
    };
  } catch {
    // Database lookup or insertion failure:
    // Fail closed — never grant administrative/privileged access on DB error
    return null;
  }
}

/**
 * Validates and sanitizes a candidate redirect URL to prevent open-redirect vulnerabilities.
 * Enforces that return destinations must be safe, relative paths within the Scamfy application.
 *
 * Rejects:
 * - External absolute URLs (e.g. "https://evil.com")
 * - Protocol-relative URLs (e.g. "//evil.com")
 * - Backslash bypasses (e.g. "/\\evil.com", "\\evil.com")
 * - Scheme injections (e.g. "javascript:alert(1)", "data:text/html,...")
 *
 * @param target - Candidate redirect URL (e.g. from query parameters)
 * @param fallback - Safe fallback destination (defaults to "/")
 * @returns Safe relative URL path string guaranteed to be same-origin internal
 */
export function getSafeRedirectUrl(target?: string | null, fallback = "/"): string {
  // Ensure the fallback itself is guaranteed to be safe and internal
  const safeFallback =
    typeof fallback === "string" &&
    fallback.startsWith("/") &&
    !fallback.startsWith("//") &&
    !fallback.includes("\\") &&
    !fallback.toLowerCase().includes("%5c") &&
    !/[\x00-\x20\x7F]/.test(fallback)
      ? fallback
      : "/";

  if (!target || typeof target !== "string") {
    return safeFallback;
  }

  // Reject strings containing ASCII control characters or whitespace
  if (/[\x00-\x20\x7F]/.test(target)) {
    return safeFallback;
  }

  const trimmed = target.trim();
  if (!trimmed || !trimmed.startsWith("/")) {
    return safeFallback;
  }

  // Reject protocol-relative URLs ("//evil.com") or backslash bypasses ("/\evil.com", "\\evil.com", "/%5c")
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    trimmed.toLowerCase().includes("%5c")
  ) {
    return safeFallback;
  }

  // Decode check to catch multi-encoded backslash or protocol-relative bypasses
  try {
    const decoded = decodeURIComponent(trimmed);
    if (
      decoded.startsWith("//") ||
      decoded.includes("\\") ||
      /[\x00-\x1F\x7F]/.test(decoded)
    ) {
      return safeFallback;
    }
  } catch {
    return safeFallback;
  }

  try {
    // Parse using a fixed dummy origin to ensure pathname and origin remain strictly local
    const dummyOrigin = "http://localhost";
    const parsed = new URL(trimmed, dummyOrigin);

    // Verify origin is completely unchanged and protocol remains http on localhost
    if (parsed.origin !== dummyOrigin) {
      return safeFallback;
    }

    // Double-check pathname starts with single "/" and is not protocol-relative
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return safeFallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return safeFallback;
  }
}

