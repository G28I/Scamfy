"use client";

import * as React from "react";
import {
  ShieldAlert,
  PhoneCall,
  ExternalLink,
  Building2,
  Lock,
  Scale,
  Landmark,
  FileSearch,
  MessageSquare,
  AlertTriangle,
  Info,
  Clock,
  Search,
  X,
  FileText,
  Phone,
} from "lucide-react";
import {
  OFFICIAL_CHANNELS,
  type OfficialChannel,
  type OfficialChannelId,
  type IdentifierType,
} from "@/lib/official-channels";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type GatewayCategoryFilter =
  | "ALL"
  | "FINANCIAL_FRAUD"
  | "TELECOM"
  | "LENDING_DEPOSITS"
  | "INVESTMENT_SECURITIES"
  | "BANK_GRIEVANCE";

export interface CategoryOption {
  readonly id: GatewayCategoryFilter;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export const GATEWAY_CATEGORIES: readonly CategoryOption[] = [
  {
    id: "ALL",
    label: "All Official Channels",
    shortLabel: "All Channels",
    description: "Browse all 8 verified Indian regulatory, cybercrime, and banking channels.",
  },
  {
    id: "FINANCIAL_FRAUD",
    label: "Financial Fraud & Unauthorized Transfers",
    shortLabel: "Financial Fraud",
    description: "Immediate reporting for unauthorized debits, UPI scams, and active financial loss.",
  },
  {
    id: "TELECOM",
    label: "Suspicious Calls, SMS & WhatsApp",
    shortLabel: "Telecom & Phishing",
    description: "Report suspected spam, phishing, and impersonation communications to telecom regulators.",
  },
  {
    id: "LENDING_DEPOSITS",
    label: "Unregulated Lending & Deposit Schemes",
    shortLabel: "Lending & Deposits",
    description: "Intelligence reporting on illegal loan apps (DLAs) and unauthorized collective deposit schemes.",
  },
  {
    id: "INVESTMENT_SECURITIES",
    label: "Securities Complaints & Investment Scams",
    shortLabel: "Securities & Investments",
    description: "Redress for registered broker disputes or confidential tips on illegal stock syndicates.",
  },
  {
    id: "BANK_GRIEVANCE",
    label: "Bank Grievance & Ombudsman Escalation",
    shortLabel: "Bank Grievance & RBI",
    description: "Formal bank disputes, Principal Nodal Officer escalation, and RBI Ombudsman filings.",
  },
];

const CATEGORY_CHANNEL_MAP: Record<GatewayCategoryFilter, readonly OfficialChannelId[]> = {
  ALL: [
    "CYBERCRIME_1930",
    "CHAKSHU_DOT",
    "RBI_SACHET",
    "SEBI_SCORES",
    "SEBI_MI_PORTAL",
    "BANK_FRAUD_DESK",
    "BANK_INTERNAL_GRIEVANCE",
    "RBI_OMBUDSMAN",
  ],
  FINANCIAL_FRAUD: ["CYBERCRIME_1930", "BANK_FRAUD_DESK"],
  TELECOM: ["CHAKSHU_DOT"],
  LENDING_DEPOSITS: ["RBI_SACHET"],
  INVESTMENT_SECURITIES: ["SEBI_SCORES", "SEBI_MI_PORTAL"],
  BANK_GRIEVANCE: ["BANK_INTERNAL_GRIEVANCE", "RBI_OMBUDSMAN"],
};

export interface OfficialReportingGatewayProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultCategory?: GatewayCategoryFilter;
  onSelectChannel?: (channel: OfficialChannel) => void;
  showEmergencyBanner?: boolean;
}

/**
 * Maps an official channel ID to an appropriate visual icon.
 */
function getChannelIcon(id: OfficialChannelId) {
  switch (id) {
    case "CYBERCRIME_1930":
      return <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" aria-hidden="true" />;
    case "CHAKSHU_DOT":
      return <MessageSquare className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />;
    case "RBI_SACHET":
      return <Landmark className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
    case "SEBI_SCORES":
      return <FileText className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
    case "SEBI_MI_PORTAL":
      return <FileSearch className="h-5 w-5 text-purple-600 dark:text-purple-400" aria-hidden="true" />;
    case "BANK_FRAUD_DESK":
      return <Lock className="h-5 w-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />;
    case "BANK_INTERNAL_GRIEVANCE":
      return <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />;
    case "RBI_OMBUDSMAN":
      return <Scale className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />;
  }
}

/**
 * Format category label for UI tags.
 */
function formatCategoryLabel(cat: string): string {
  switch (cat) {
    case "CRIME_INVESTIGATION":
      return "Law Enforcement / Police";
    case "TELECOM_INTELLIGENCE":
      return "Telecom Intelligence";
    case "REGULATORY_INTELLIGENCE":
      return "Regulatory Intelligence";
    case "GRIEVANCE_REDRESSAL":
      return "Grievance Redressal";
    default:
      return cat;
  }
}

/**
 * Format identifier label for UI pills.
 */
function formatIdentifierLabel(id: IdentifierType): string {
  switch (id) {
    case "PHONE":
      return "Phone Number";
    case "UPI":
      return "UPI ID / VPA";
    case "BANK_ACCOUNT":
      return "Bank Account";
    case "UTR":
      return "Transaction UTR";
    case "URL":
      return "Link / URL";
    case "DOMAIN":
      return "Web Domain";
    case "APP_NAME":
      return "App Name";
    case "EMAIL":
      return "Email Address";
    case "HANDLE":
      return "Social Handle";
    default:
      return id;
  }
}

/**
 * Official Reporting Gateway Directory UI (OFF-01, OFF-03, UX-01, UX-05).
 *
 * Provides a categorized, authoritative directory of verified Indian cyber fraud
 * and dispute channels derived strictly from `lib/official-channels.ts`.
 *
 * Core Guarantees:
 * - Single source of truth: derives channel metadata directly from `OFFICIAL_CHANNELS`.
 * - Demarcates the 3 bank routes: Bank Fraud Desk vs Bank Internal Grievance vs RBI Ombudsman.
 * - Demarcates SEBI SCORES 2.0 (registered) from SEBI MI Portal (unregistered).
 * - Distinguishes RBI Sachet from urgent cyber fraud reporting.
 * - Secure outbound links: `rel="noopener noreferrer"`, zero query params, no fabricated links for banks.
 * - Includes prominent Anti-Recovery-Scam Warning Notice.
 * - Accessible, responsive, with visible focus and keyboard navigation.
 */
export function OfficialReportingGateway({
  defaultCategory = "ALL",
  onSelectChannel,
  showEmergencyBanner = true,
  className,
  ...props
}: OfficialReportingGatewayProps) {
  const [selectedCategory, setSelectedCategory] = React.useState<GatewayCategoryFilter>(defaultCategory);
  const [searchQuery, setSearchQuery] = React.useState("");

  // Retrieve channel objects from shared registry
  const channels = React.useMemo(() => {
    return Object.values(OFFICIAL_CHANNELS);
  }, []);

  // Filter channels based on selected category and search query
  const filteredChannels = React.useMemo(() => {
    const allowedIds = CATEGORY_CHANNEL_MAP[selectedCategory];
    const categoryFiltered = channels.filter((channel) => allowedIds.includes(channel.id));

    if (!searchQuery.trim()) {
      return categoryFiltered;
    }

    const query = searchQuery.toLowerCase().trim();
    return categoryFiltered.filter((channel) => {
      return (
        channel.name.toLowerCase().includes(query) ||
        channel.shortName.toLowerCase().includes(query) ||
        channel.governingAgency.toLowerCase().includes(query) ||
        channel.scope.toLowerCase().includes(query) ||
        (channel.helplineNumber && channel.helplineNumber.toLowerCase().includes(query)) ||
        channel.regulatorySource.toLowerCase().includes(query)
      );
    });
  }, [channels, selectedCategory, searchQuery]);

  const activeCategoryMeta: CategoryOption = React.useMemo(() => {
    return GATEWAY_CATEGORIES.find((c) => c.id === selectedCategory) ?? GATEWAY_CATEGORIES[0]!;
  }, [selectedCategory]);

  return (
    <div className={cn("w-full space-y-8", className)} {...props}>
      {/* 1. Header Section */}
      <div className="space-y-3 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 text-primary text-xs font-semibold px-2.5 py-1 flex items-center gap-1.5"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Official Indian Fraud Reporting Directory
          </Badge>
          <span className="text-xs text-muted-foreground font-medium">
            Source-backed &bull; Zero fabricated channels
          </span>
        </div>

        <h2
          id="official-gateway-heading"
          className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground"
        >
          Official Fraud Reporting &amp; Regulatory Gateway
        </h2>

        <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
          Direct access to verified Indian statutory reporting channels, telecom intelligence,
          and regulatory grievance mechanisms. Scamfy guides you through the correct official route
          based on your specific situation.
        </p>
      </div>

      {/* 2. Rapid-Response Emergency Banner (Financial Loss Action) */}
      {showEmergencyBanner && (
        <aside
          role="region"
          aria-label="Active Financial Loss Action Protocol"
          className="rounded-xl border border-red-500/40 bg-red-500/10 dark:bg-red-950/40 p-4 sm:p-5 text-left text-red-950 dark:text-red-100 shadow-sm"
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white shadow-sm mt-0.5">
                <PhoneCall
                  className="h-5 w-5 animate-pulse motion-reduce:animate-none"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm sm:text-base text-red-900 dark:text-red-100">
                    Active Financial Loss or Unauthorized Transfer?
                  </span>
                  <Badge
                    variant="destructive"
                    className="bg-red-600 text-white text-[10px] font-bold uppercase py-0 px-2"
                  >
                    Immediate Action
                  </Badge>
                </div>
                <p className="text-xs text-red-800 dark:text-red-200 leading-relaxed max-w-2xl">
                  Call the National Cyber Crime Helpline at <strong>1930</strong> immediately to trigger
                  CFCFRMS inter-bank alerts, and notify your bank&apos;s 24x7 fraud desk using the verified
                  number on the back of your physical card or official banking app.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
              <Button asChild variant="emergency" className="min-h-[44px]">
                <a
                  href="tel:1930"
                  aria-label="Call National Cyber Crime Helpline at 1930"
                >
                  <PhoneCall className="h-4 w-4 mr-2" aria-hidden="true" />
                  <span>Call 1930 Helpline</span>
                </a>
              </Button>
            </div>
          </div>
        </aside>
      )}

      {/* 3. Anti-Recovery-Scam Notice */}
      <aside
        role="region"
        aria-label="Anti-Recovery-Scam Warning"
        className="rounded-xl border border-amber-500/40 bg-amber-500/10 dark:bg-amber-950/30 p-4 sm:p-5 text-left space-y-2.5 shadow-sm"
      >
        <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <span>Notice on Fake &ldquo;Fund Recovery&rdquo; Scams</span>
        </div>
        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed max-w-3xl">
          <strong>Scamfy cannot guarantee that defrauded funds will be frozen or recovered.</strong> Be
          extremely vigilant against private individuals, social media handles, or &ldquo;ethical hacker&rdquo;
          services claiming they can recover stolen money for an upfront fee. Official recovery occurs solely
          through official banking systems, 1930 CFCFRMS alerts, and police/court orders. Never share OTPs,
          PINs, passwords, or remote-access access with anyone.
        </p>
      </aside>

      {/* 4. Filter & Search Controls */}
      <div className="space-y-4 text-left">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Select Incident Category
            </h3>
            <p className="text-xs text-muted-foreground">
              {activeCategoryMeta.description}
            </p>
          </div>

          {/* Search Box */}
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              placeholder="Search channels or agencies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8 text-xs h-9 min-h-[36px]"
              aria-label="Search official reporting channels"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search query"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Category Pill Buttons */}
        <div
          role="tablist"
          aria-label="Official channel category filters"
          className="flex flex-wrap gap-2"
        >
          {GATEWAY_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <Button
                key={cat.id}
                role="tab"
                aria-selected={isSelected}
                aria-controls="channels-grid"
                id={`tab-${cat.id}`}
                variant={isSelected ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  "text-xs transition-all min-h-[36px]",
                  isSelected
                    ? "shadow-sm font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {cat.shortLabel}
                {cat.id !== "ALL" && (
                  <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground">
                    {CATEGORY_CHANNEL_MAP[cat.id].length}
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        {/* Screen Reader Live Region */}
        <div className="sr-only" aria-live="polite">
          Showing {filteredChannels.length} official channels for {activeCategoryMeta.label}.
        </div>
      </div>

      {/* 5. Channel Cards Grid */}
      <div
        id="channels-grid"
        role="tabpanel"
        aria-labelledby={`tab-${selectedCategory}`}
        className="space-y-4"
      >
        {filteredChannels.length === 0 ? (
          <Card className="p-8 text-center space-y-3">
            <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Search className="h-6 w-6" aria-hidden="true" />
            </div>
            <h4 className="text-base font-semibold text-foreground">
              No official channels matched your query
            </h4>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              We couldn&apos;t find any reporting channels matching &ldquo;{searchQuery}&rdquo; in this
              category.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("ALL");
              }}
              className="text-xs mt-2"
            >
              Reset Filters &amp; Search
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredChannels.map((channel) => (
              <Card
                key={channel.id}
                className={cn(
                  "flex flex-col justify-between border-border bg-card shadow-sm hover:border-primary/40 transition-colors text-left",
                  channel.id === "CYBERCRIME_1930" && "border-red-500/30 dark:border-red-900/60"
                )}
              >
                <CardHeader className="space-y-2.5 pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground mt-0.5">
                        {getChannelIcon(channel.id)}
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-foreground leading-snug">
                          {channel.name}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground font-medium mt-0.5">
                          {channel.governingAgency}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge variant="secondary" className="text-[10px] font-semibold py-0.5">
                      {formatCategoryLabel(channel.category)}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] text-muted-foreground py-0.5 flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{channel.operatingHours}</span>
                    </Badge>
                    {channel.helplineNumber && (
                      <Badge variant="outline" className="text-[10px] font-mono py-0.5 flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        <span>{channel.helplineNumber}</span>
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3.5 text-xs text-muted-foreground leading-relaxed pt-0">
                  {/* Scope description */}
                  <p className="text-foreground text-xs leading-relaxed">
                    {channel.scope}
                  </p>

                  {/* Accepted Identifiers */}
                  {channel.acceptedIdentifiers.length > 0 && (
                    <div className="space-y-1">
                      <span className="font-semibold text-foreground text-[11px] block uppercase tracking-wider">
                        Accepted Evidence &amp; Identifiers:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {channel.acceptedIdentifiers.map((ident) => (
                          <span
                            key={ident}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-muted/80 text-foreground border border-border/60"
                          >
                            {formatIdentifierLabel(ident)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Procedural Limitations */}
                  {channel.proceduralLimitations.length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/30 p-2.5">
                      <span className="font-semibold text-foreground text-[11px] flex items-center gap-1">
                        <Info className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                        Procedural Realities &amp; Limitations:
                      </span>
                      <ul className="space-y-1 list-disc pl-4 text-[11px] text-muted-foreground leading-snug">
                        {channel.proceduralLimitations.map((lim, idx) => (
                          <li key={idx}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Regulatory source */}
                  <div className="text-[10px] text-muted-foreground font-mono truncate">
                    Authority: {channel.regulatorySource}
                  </div>
                </CardContent>

                <CardFooter className="pt-2 border-t border-border/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-muted/10">
                  {channel.officialUrl ? (
                    <div className="flex items-center justify-between sm:justify-start gap-2 w-full">
                      <Button asChild variant="outline" size="sm" className="min-h-[36px] w-full sm:w-auto">
                        <a
                          href={channel.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${channel.shortName} official portal in a new tab`}
                          className="flex items-center gap-1.5 font-semibold"
                        >
                          <span>Open Official Portal</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </Button>

                      {channel.id === "CYBERCRIME_1930" && (
                        <Button asChild variant="emergency" size="sm" className="min-h-[36px] w-full sm:w-auto">
                          <a href="tel:1930" aria-label="Call National Cyber Crime Helpline at 1930">
                            <PhoneCall className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                            <span>Call 1930</span>
                          </a>
                        </Button>
                      )}
                    </div>
                  ) : (
                    /* Safe contact guidance for channels without a generic URL (Bank Fraud Desk & Grievance Desk) */
                    <div className="w-full rounded bg-amber-500/10 border border-amber-500/20 p-2 text-[11px] text-amber-950 dark:text-amber-200">
                      <span className="font-semibold block text-amber-700 dark:text-amber-300">
                        No Generic External URL (Bank-Specific Action Required):
                      </span>
                      <span className="leading-snug block mt-0.5 text-muted-foreground">
                        {channel.officialContactGuidance}
                      </span>
                    </div>
                  )}

                  {onSelectChannel && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectChannel(channel)}
                      className="text-xs min-h-[36px]"
                    >
                      Select Channel
                    </Button>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* 6. Disclaimers Footer */}
      <footer className="text-xs text-muted-foreground text-center space-y-1 pt-4 border-t border-border/40">
        <p>
          Opening official portals or following guidance does not automatically submit a formal
          complaint. All submissions must be completed directly on the respective official government
          or bank platform.
        </p>
      </footer>
    </div>
  );
}
