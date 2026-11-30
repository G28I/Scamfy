// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SignInPage from "@/app/sign-in/[[...sign-in]]/page";
import SignUpPage from "@/app/sign-up/[[...sign-up]]/page";

// Mock Clerk SignIn and SignUp components to inspect props passed to them
const mockSignInProps: Array<Record<string, unknown>> = [];
const mockSignUpProps: Array<Record<string, unknown>> = [];

vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  Show: ({ children, when }: { children: React.ReactNode; when: string }) =>
    when === "signed-out" ? React.createElement(React.Fragment, null, children) : null,
  UserButton: () => React.createElement("div", { "data-testid": "user-button" }, "UserButton"),
  SignInButton: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SignUpButton: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SignIn: (props: Record<string, unknown>) => {
    mockSignInProps.push(props);
    return React.createElement("div", {
      "data-testid": "clerk-sign-in",
      "data-force-redirect": props.forceRedirectUrl as string,
    });
  },
  SignUp: (props: Record<string, unknown>) => {
    mockSignUpProps.push(props);
    return React.createElement("div", {
      "data-testid": "clerk-sign-up",
      "data-force-redirect": props.forceRedirectUrl as string,
    });
  },
  useUser: () => ({ isSignedIn: false, user: null }),
  useAuth: () => ({ isSignedIn: false, userId: null, isLoaded: true }),
}));

describe("Authentication Pages Safe Return Wiring & Truthful Messaging", () => {
  describe("Sign In Page (/sign-in)", () => {
    it("renders truthful account benefits and escape link without overpromising", async () => {
      const page = await SignInPage({ searchParams: Promise.resolve({}) });
      render(page);

      expect(screen.getByRole("heading", { level: 1, name: /Keep your next steps in one place/i })).toBeDefined();
      expect(
        screen.getByText(
          /Create an account to contribute suspicious indicators to Scamfy's community threat intelligence\. Continue using basic scam checks without an account\./i
        )
      ).toBeDefined();
      expect(
        screen.getByRole("link", { name: /Continue using basic scam checks without an account/i })
      ).toBeDefined();
    });

    it("wires safe internal return destination into Clerk forceRedirectUrl and fallbackRedirectUrl", async () => {
      mockSignInProps.length = 0;
      const page = await SignInPage({
        searchParams: Promise.resolve({ redirect_url: "/cases" }),
      });
      render(page);

      const lastCall = mockSignInProps[mockSignInProps.length - 1];
      expect(lastCall).toBeDefined();
      expect(lastCall?.forceRedirectUrl).toBe("/cases");
      expect(lastCall?.fallbackRedirectUrl).toBe("/cases");
      expect(lastCall?.signUpUrl).toBe("/sign-up?redirect_url=%2Fcases");
    });

    it("sanitizes protocol-relative URL to root fallback", async () => {
      mockSignInProps.length = 0;
      const page = await SignInPage({
        searchParams: Promise.resolve({ redirect_url: "//evil.example.com" }),
      });
      render(page);

      const lastCall = mockSignInProps[mockSignInProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signUpUrl).toBe("/sign-up");
    });

    it("sanitizes absolute external URL to root fallback", async () => {
      mockSignInProps.length = 0;
      const page = await SignInPage({
        searchParams: Promise.resolve({ redirect_url: "https://evil.example.com/steal" }),
      });
      render(page);

      const lastCall = mockSignInProps[mockSignInProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signUpUrl).toBe("/sign-up");
    });

    it("sanitizes javascript: pseudo-scheme to root fallback", async () => {
      mockSignInProps.length = 0;
      const page = await SignInPage({
        searchParams: Promise.resolve({ redirect_url: "javascript:alert(1)" }),
      });
      render(page);

      const lastCall = mockSignInProps[mockSignInProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signUpUrl).toBe("/sign-up");
    });
  });

  describe("Sign Up Page (/sign-up)", () => {
    it("renders truthful account benefits and escape link without overpromising", async () => {
      const page = await SignUpPage({ searchParams: Promise.resolve({}) });
      render(page);

      expect(screen.getByRole("heading", { level: 1, name: /Keep your next steps in one place/i })).toBeDefined();
      expect(
        screen.getByText(
          /Create an account to contribute suspicious indicators to Scamfy's community threat intelligence\. Continue using basic scam checks without an account\./i
        )
      ).toBeDefined();
      expect(
        screen.getByRole("link", { name: /Continue using basic scam checks without an account/i })
      ).toBeDefined();
    });

    it("wires safe internal return destination into Clerk forceRedirectUrl and fallbackRedirectUrl", async () => {
      mockSignUpProps.length = 0;
      const page = await SignUpPage({
        searchParams: Promise.resolve({ redirect_url: "/intel?tab=recent" }),
      });
      render(page);

      const lastCall = mockSignUpProps[mockSignUpProps.length - 1];
      expect(lastCall).toBeDefined();
      expect(lastCall?.forceRedirectUrl).toBe("/intel?tab=recent");
      expect(lastCall?.fallbackRedirectUrl).toBe("/intel?tab=recent");
      expect(lastCall?.signInUrl).toBe("/sign-in?redirect_url=%2Fintel%3Ftab%3Drecent");
    });

    it("sanitizes protocol-relative URL to root fallback", async () => {
      mockSignUpProps.length = 0;
      const page = await SignUpPage({
        searchParams: Promise.resolve({ redirect_url: "//phishing.com" }),
      });
      render(page);

      const lastCall = mockSignUpProps[mockSignUpProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signInUrl).toBe("/sign-in");
    });

    it("sanitizes absolute external URL to root fallback", async () => {
      mockSignUpProps.length = 0;
      const page = await SignUpPage({
        searchParams: Promise.resolve({ redirect_url: "https://attacker.org" }),
      });
      render(page);

      const lastCall = mockSignUpProps[mockSignUpProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signInUrl).toBe("/sign-in");
    });

    it("sanitizes backslash bypass to root fallback", async () => {
      mockSignUpProps.length = 0;
      const page = await SignUpPage({
        searchParams: Promise.resolve({ redirect_url: "/\\evil.com" }),
      });
      render(page);

      const lastCall = mockSignUpProps[mockSignUpProps.length - 1];
      expect(lastCall?.forceRedirectUrl).toBe("/");
      expect(lastCall?.fallbackRedirectUrl).toBe("/");
      expect(lastCall?.signInUrl).toBe("/sign-in");
    });
  });
});
