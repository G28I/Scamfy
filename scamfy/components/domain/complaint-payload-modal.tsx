"use client";

import * as React from "react";
import {
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  ShieldAlert,
  Info,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  buildFactualComplaintPayload,
  type ComplaintPayloadInput,
  type ComplaintPayloadResult,
} from "@/lib/complaint-builder";
import type { OfficialChannel } from "@/lib/official-channels";
import { cn } from "@/lib/utils";

export interface ComplaintPayloadModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  payloadInput: ComplaintPayloadInput;
  officialChannel?: OfficialChannel;
  onProceedToPortal?: () => void;
}

/**
 * Factual Complaint Payload & Authorization Preview Modal (OFF-04, UX-01, UX-04).
 *
 * Previews the standardized, objective incident narrative before copying or exporting.
 * Enforces strict separation of actions:
 * - Previewing does not copy.
 * - Copying does not submit.
 * - Downloading text file does not submit.
 * - Opening the portal in a new tab does not submit.
 *
 * All submissions must be authorized and completed directly on the official portal by the user.
 */
export function ComplaintPayloadModal({
  isOpen,
  onOpenChange,
  payloadInput,
  officialChannel,
  onProceedToPortal,
}: ComplaintPayloadModalProps) {
  const [copied, setCopied] = React.useState(false);
  const [downloaded, setDownloaded] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"narrative" | "dossier">("narrative");

  // Compile factual narrative deterministically
  const payloadResult: ComplaintPayloadResult = React.useMemo(() => {
    return buildFactualComplaintPayload(payloadInput);
  }, [payloadInput]);

  // Clipboard copy handler with 2000ms feedback
  const handleCopy = React.useCallback(async () => {
    const textToCopy =
      viewMode === "narrative" ? payloadResult.formattedNarrative : payloadResult.dossierText;

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Fallback if clipboard API is blocked in sandbox
    }
  }, [viewMode, payloadResult]);

  // Client-side .txt dossier file download
  const handleDownloadDossier = React.useCallback(() => {
    try {
      if (typeof window !== "undefined" && typeof document !== "undefined") {
        const blob = new Blob([payloadResult.dossierText], {
          type: "text/plain;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const dateStamp = new Date().toISOString().split("T")[0];
        link.href = url;
        link.download = `scamfy-complaint-dossier-${dateStamp}.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        setDownloaded(true);
        setTimeout(() => setDownloaded(false), 2500);
      }
    } catch {
      // Download fallback
    }
  }, [payloadResult.dossierText]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        role="dialog"
        aria-describedby="complaint-payload-description"
        className="max-h-[92vh] overflow-y-auto sm:max-w-3xl border-border bg-background/95 backdrop-blur-md shadow-2xl p-6"
      >
        <DialogHeader className="space-y-3 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-primary/40 bg-primary/5 text-primary text-xs font-semibold px-2.5 py-0.5 flex items-center gap-1.5"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Pre-Submission Inspection
            </Badge>

            {officialChannel && (
              <Badge variant="secondary" className="text-xs">
                Target: {officialChannel.shortName}
              </Badge>
            )}

            {payloadResult.summaryMetadata.lossFormatted && (
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                Loss: {payloadResult.summaryMetadata.lossFormatted}
              </span>
            )}
          </div>

          <DialogTitle className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary shrink-0" aria-hidden="true" />
            Formal Incident Narrative (Review Before Authorization)
          </DialogTitle>

          <DialogDescription
            id="complaint-payload-description"
            className="text-xs sm:text-sm text-muted-foreground leading-relaxed"
          >
            Review the standardized, factual narrative below. Data is strictly separated into
            user-reported facts, technical indicators, and official regulatory context. Zero legal
            conclusions are made.
          </DialogDescription>
        </DialogHeader>

        {/* 1. Provenance Badges Legend */}
        <div className="flex flex-wrap items-center gap-2 text-xs py-1 border-y border-border/60">
          <span className="text-muted-foreground font-semibold">Provenance:</span>
          <Badge
            variant="outline"
            className="border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-300 text-[11px]"
          >
            User-Reported Facts ({payloadResult.userReportedFacts.length})
          </Badge>
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[11px]"
          >
            Technical Identifiers ({payloadResult.technicalIdentifiers.length})
          </Badge>
          <Badge
            variant="outline"
            className="border-border bg-muted/60 text-muted-foreground text-[11px]"
          >
            Verified Regulatory Notes ({payloadResult.regulatoryNotes.length})
          </Badge>
        </div>

        {/* 2. Format Toggle (Narrative vs Full Dossier) */}
        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <span className="font-semibold text-foreground">Payload Preview:</span>
          <div className="flex items-center rounded-lg border border-border p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => setViewMode("narrative")}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                viewMode === "narrative"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Narrative Statement
            </button>
            <button
              type="button"
              onClick={() => setViewMode("dossier")}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                viewMode === "dossier"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Full Evidence Dossier (.txt)
            </button>
          </div>
        </div>

        {/* 3. Pre-formatted Review Card */}
        <div className="rounded-lg border border-border bg-muted/30 p-3 sm:p-4 text-left">
          <pre
            tabIndex={0}
            aria-label="Compiled incident narrative text"
            className="font-mono text-[11px] sm:text-xs leading-relaxed text-foreground whitespace-pre-wrap break-words max-h-56 sm:max-h-64 overflow-y-auto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring p-1"
          >
            {viewMode === "narrative"
              ? payloadResult.formattedNarrative
              : payloadResult.dossierText}
          </pre>
        </div>

        {/* Screen Reader Announcement for Copy/Download Actions */}
        <div className="sr-only" aria-live="polite">
          {copied ? "Narrative copied to clipboard." : ""}
          {downloaded ? "Complaint dossier downloaded as text file." : ""}
        </div>

        {/* 4. Mandatory Submission Status Notice (Correction E & OOS-05) */}
        <div
          role="status"
          aria-label="Non-Submission Status Disclosure"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200 text-left space-y-1"
        >
          <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            Mandatory Submission Notice
          </div>
          <p className="leading-relaxed text-amber-950 dark:text-amber-100">
            Scamfy prepares and formats this factual narrative for your convenience. Opening the
            government portal or copying text <strong>does NOT submit a report</strong>. You must
            paste or attach this information and submit your complaint directly on the official
            portal.
          </p>
        </div>

        {/* 5. Dialog Actions (Distinct Buttons for Copy, Download, and Portal Navigation) */}
        <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="w-full sm:w-auto text-xs min-h-[40px] flex items-center justify-center gap-1.5"
            aria-label="Copy Narrative to Clipboard"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Copied to Clipboard (2000ms)
                </span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy Narrative to Clipboard</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleDownloadDossier}
            className="w-full sm:w-auto text-xs min-h-[40px] flex items-center justify-center gap-1.5"
            aria-label="Download Complaint Dossier as text file"
          >
            {downloaded ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>Dossier Downloaded</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Dossier (.txt)</span>
              </>
            )}
          </Button>

          {officialChannel?.officialUrl ? (
            <Button asChild variant="default" className="w-full sm:w-auto text-xs min-h-[40px]">
              <a
                href={officialChannel.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onProceedToPortal}
                aria-label={`Open ${officialChannel.shortName} official portal in a new tab`}
                className="flex items-center justify-center gap-1.5 font-bold"
              >
                <span>Open {officialChannel.shortName} (External)</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto text-xs min-h-[40px]"
            >
              Done &amp; Close Preview
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
