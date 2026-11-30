import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/shared/site-header";
import { SiteFooter } from "@/components/shared/site-footer";
import { Button } from "@/components/ui/button";
import { FolderLock, ShieldCheck, FileText, Lock, PlusCircle, PhoneCall } from "lucide-react";

export const metadata: Metadata = {
  title: "Victim Case Center",
  description:
    "Private incident timeline and evidence organizer to help fraud victims document cyber extortion and UPI scams before filing official police reports.",
};

/**
 * Victim Case Center page component.
 * Protected server-side: unauthenticated visitors are redirected to sign-in.
 * Provides private workspace guidance for victims organizing evidence before filing cybercrime reports.
 *
 * @returns React JSX element rendering the cases workspace page
 */
export default async function CasesPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in?redirect_url=/cases");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground selection:bg-primary/20">
      <SiteHeader />

      <main className="flex-1 py-10 sm:py-16">
        <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-10">
          {/* Header */}
          <div className="border-b border-border/80 pb-8 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-semibold text-foreground">
              <FolderLock className="h-3.5 w-3.5 text-primary" />
              <span>Private Incident Preparation Guidance</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
              Victim Case Center
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Organize incident facts, transaction identifiers, and chronological notes systematically before submitting official reports to the National Cyber Crime Portal (1930).
            </p>
          </div>

          {/* Privacy & Confidentiality Notice */}
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-emerald-950 dark:text-emerald-300 font-bold text-sm">
              <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Confidential Incident Preparation Session</span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed">
              Incident preparation guidance is strictly isolated to your authenticated session. Incident details and financial references are never published to public threat directories or indexed by search engines.
            </p>
          </div>

          {/* Empty Case Vault State / Action Area */}
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-10 sm:p-14 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted border border-border text-muted-foreground">
              <FileText className="h-7 w-7 text-primary" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-bold text-foreground">Victim Case Organization Guidance</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Organize incident timelines, screenshots, and transaction records privately before filing official cybercrime reports. You can triage suspicious communications or search verified threat intelligence below.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button asChild size="default" className="font-bold gap-2">
                <Link href="/">
                  <PlusCircle className="h-4 w-4" />
                  Analyze Suspicious Message
                </Link>
              </Button>
              <Button asChild variant="outline" size="default" className="font-semibold gap-2">
                <Link href="/intel">
                  <ShieldCheck className="h-4 w-4" />
                  Search Known Threat Intel
                </Link>
              </Button>
            </div>
          </div>

          {/* Helpline Callout */}
          <div className="rounded-xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/80 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-red-600 text-white shrink-0">
                <PhoneCall className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <span className="text-sm sm:text-base font-bold text-foreground block">
                  Financial Fraud Emergency Helpline
                </span>
                <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
                  If money was debited from your bank account, call <strong className="font-semibold text-foreground">1930</strong> as soon as possible to request emergency transaction freezing.
                </p>
              </div>
            </div>
            <a
              href="tel:1930"
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-red-700 shrink-0 shadow-sm transition-colors"
            >
              Call 1930 Now
            </a>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
