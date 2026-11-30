import { SignUp } from "@clerk/nextjs";
import { SiteHeader } from "@/components/shared/site-header";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { getSafeRedirectUrl } from "@/lib/auth";

export const metadata = {
  title: "Create Account — Scamfy",
  description:
    "Create a free account to contribute suspicious indicators to Scamfy's community threat intelligence.",
};

interface SignUpPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * User registration and sign-up page component powered by Clerk authentication.
 * Enforces safe-return-URL validation against open redirects.
 *
 * @param props - Next.js page props containing query searchParams
 * @returns React JSX element rendering the registration view
 */
export default async function SignUpPage(props: SignUpPageProps) {
  const searchParams = await props.searchParams;
  const rawRedirect =
    typeof searchParams.redirect_url === "string"
      ? searchParams.redirect_url
      : typeof searchParams.fallback_redirect_url === "string"
      ? searchParams.fallback_redirect_url
      : null;
  const safeRedirect = getSafeRedirectUrl(rawRedirect, "/");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary/20">
      <SiteHeader />
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" />
            <span>Encrypted Identity Registration</span>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Keep your next steps in one place
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm mx-auto">
              Create an account to contribute suspicious indicators to Scamfy&apos;s community threat intelligence. Continue using basic scam checks without an account.
            </p>
          </div>

          <div className="flex justify-center pt-2">
            <SignUp
              routing="path"
              path="/sign-up"
              signInUrl={`/sign-in${safeRedirect !== "/" ? `?redirect_url=${encodeURIComponent(safeRedirect)}` : ""}`}
              forceRedirectUrl={safeRedirect}
              fallbackRedirectUrl={safeRedirect}
            />
          </div>

          <div className="pt-2">
            <Link
              href="/"
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors"
            >
              Continue using basic scam checks without an account
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
