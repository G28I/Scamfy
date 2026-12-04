"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  X,
  Copy,
  Check,
  ExternalLink,
  PhoneCall,
  Info,
  CheckSquare,
  Square,
  RotateCcw,
  Building2,
  FileText,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  buildFactualComplaintPayload,
  type ComplaintPayloadInput,
  type ComplaintPayloadResult,
} from "@/lib/complaint-builder";
import type { OfficialChannel } from "@/lib/official-channels";
import { cn } from "@/lib/utils";

export interface TransferrableField {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly provenanceLabel: string;
  readonly provenanceType: "user" | "extracted" | "regulatory";
  readonly isMultilined?: boolean;
}

/**
 * Pure extraction utility that gathers only present, non-empty complaint fields
 * from input and compiled payload. Never invents missing data.
 */
export function extractTransferrableFields(
  payloadInput?: ComplaintPayloadInput,
  payloadResult?: ComplaintPayloadResult
): readonly TransferrableField[] {
  const fields: TransferrableField[] = [];

  // 1. Transaction Ref / UTR
  if (payloadInput?.transactionUtr?.trim()) {
    fields.push({
      id: "field-transaction-utr",
      label: "Transaction Ref / UTR",
      value: payloadInput.transactionUtr.trim(),
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 2. Incident Date & Time
  const timestamp =
    payloadResult?.summaryMetadata?.incidentTimestamp ||
    [payloadInput?.incidentDate, payloadInput?.incidentTime].filter(Boolean).join(" ").trim();
  if (timestamp) {
    fields.push({
      id: "field-incident-timestamp",
      label: "Incident Date & Time",
      value: timestamp,
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 3. Estimated Financial Loss
  const lossStr =
    payloadResult?.summaryMetadata?.lossFormatted ||
    (payloadInput?.estimatedLossInr !== undefined && payloadInput.estimatedLossInr > 0
      ? `₹${payloadInput.estimatedLossInr.toLocaleString("en-IN")}`
      : "");
  if (lossStr) {
    fields.push({
      id: "field-loss-amount",
      label: "Estimated Financial Loss",
      value: lossStr,
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 4. Payment Mode
  const paymentMode =
    payloadResult?.summaryMetadata?.paymentMode || payloadInput?.paymentMode?.trim();
  if (paymentMode) {
    fields.push({
      id: "field-payment-mode",
      label: "Payment Mode",
      value: paymentMode,
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 5. Victim Bank
  if (payloadInput?.bankName?.trim()) {
    fields.push({
      id: "field-victim-bank",
      label: "Victim Bank",
      value: payloadInput.bankName.trim(),
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 6. Platform / Communication Medium
  const platform = payloadResult?.summaryMetadata?.platform || payloadInput?.platformUsed?.trim();
  if (platform) {
    fields.push({
      id: "field-platform",
      label: "Contact Platform / Channel",
      value: platform,
      provenanceLabel: "User-Reported Fact",
      provenanceType: "user",
    });
  }

  // 7. Suspect Identifiers (from payloadResult.technicalIdentifiers or payloadInput.suspectIdentifiers)
  if (payloadResult?.technicalIdentifiers && payloadResult.technicalIdentifiers.length > 0) {
    payloadResult.technicalIdentifiers.forEach((ident, idx) => {
      if (ident.value?.trim()) {
        fields.push({
          id: `field-suspect-id-${idx}`,
          label: `Suspect ${ident.type || "Identifier"}`,
          value: ident.value.trim(),
          provenanceLabel: ident.provenanceLabel || "Extracted Technical Indicator",
          provenanceType: ident.provenance === "EXTRACTED_BY_SCAN" ? "extracted" : "user",
        });
      }
    });
  } else if (payloadInput?.suspectIdentifiers && payloadInput.suspectIdentifiers.length > 0) {
    payloadInput.suspectIdentifiers.forEach((ident, idx) => {
      if (ident.value?.trim()) {
        fields.push({
          id: `field-suspect-id-${idx}`,
          label: `Suspect ${ident.type || "Identifier"}`,
          value: ident.value.trim(),
          provenanceLabel:
            ident.provenance === "EXTRACTED_BY_SCAN"
              ? "Extracted Technical Indicator"
              : "User-Reported Fact",
          provenanceType: ident.provenance === "EXTRACTED_BY_SCAN" ? "extracted" : "user",
        });
      }
    });
  }

  // 8. Factual Incident Narrative
  const narrative =
    payloadResult?.formattedNarrative?.trim() || payloadInput?.victimStatement?.trim();
  if (narrative) {
    fields.push({
      id: "field-factual-narrative",
      label: "Factual Incident Narrative",
      value: narrative,
      provenanceLabel: "Standardized Factual Narrative",
      provenanceType: "regulatory",
      isMultilined: true,
    });
  }

  return fields;
}

export interface ReportingHandoffDrawerProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly channel?: OfficialChannel;
  readonly payloadInput?: ComplaintPayloadInput;
  readonly payloadResult?: ComplaintPayloadResult;
  readonly className?: string;
}

/**
 * Hybrid Submission Drawer & Verified Deep Links (Task 5 — OFF-04, OFF-05, OOS-05).
 *
 * An accessible dockable side drawer that assists victims in transferring
 * standardized factual data directly into authentic official reporting portals.
 *
 * Core Guarantees:
 * - Direct official deep links opened in a new tab with rel="noopener noreferrer".
 * - ZERO query parameter pollution: never attaches sensitive complaint facts to URLs.
 * - Channels with no generic URL provide verified contact procedures instead of fake links.
 * - Field-by-field clipboard triggers with 2000ms tactile feedback and polite screen reader announcements.
 * - Interactive transfer checklist allowing victims to track pasted items.
 * - Prominent non-submission disclosure making it explicit that Scamfy does not submit reports.
 */
export function ReportingHandoffDrawer({
  isOpen,
  onOpenChange,
  channel,
  payloadInput,
  payloadResult: initialPayloadResult,
  className,
}: ReportingHandoffDrawerProps) {
  // Compile payload result if input provided but result was omitted
  const compiledResult = React.useMemo(() => {
    if (initialPayloadResult) return initialPayloadResult;
    if (payloadInput) return buildFactualComplaintPayload(payloadInput);
    return undefined;
  }, [initialPayloadResult, payloadInput]);

  // Extract only non-empty fields present in data
  const fields = React.useMemo(() => {
    return extractTransferrableFields(payloadInput, compiledResult);
  }, [payloadInput, compiledResult]);

  // Stable content signature to avoid resetting state on unstable inline object references
  const contextSignature = React.useMemo(() => {
    const channelPart = channel?.id ?? "";
    const narrativePart = compiledResult?.formattedNarrative ?? "";
    const fieldsPart = fields.map((f) => `${f.id}:${f.value}`).join("|");
    return `${channelPart}::${narrativePart}::${fieldsPart}`;
  }, [channel?.id, compiledResult?.formattedNarrative, fields]);

  // Checklist tracking which fields user has marked as transferred
  const [transferredFields, setTransferredFields] = React.useState<Record<string, boolean>>({});

  // Individual field copy state tracking
  const [copiedFieldId, setCopiedFieldId] = React.useState<string | null>(null);
  const [copyErrorFieldId, setCopyErrorFieldId] = React.useState<string | null>(null);

  // Bulk copy state
  const [copiedAll, setCopiedAll] = React.useState(false);

  // Screen reader announcement state
  const [announcement, setAnnouncement] = React.useState<string>("");

  // Monotonic session generation incremented on close/reopen or channel/payload change
  const [sessionGen, setSessionGen] = React.useState(0);
  const [prevIsOpen, setPrevIsOpen] = React.useState(isOpen);
  const [prevContextSignature, setPrevContextSignature] = React.useState(contextSignature);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    setSessionGen((g) => g + 1);
    if (!isOpen) {
      setCopiedFieldId(null);
      setCopyErrorFieldId(null);
      setCopiedAll(false);
      setAnnouncement("");
    }
  }

  if (contextSignature !== prevContextSignature) {
    setPrevContextSignature(contextSignature);
    setSessionGen((g) => g + 1);
    setTransferredFields({});
    setCopiedFieldId(null);
    setCopyErrorFieldId(null);
    setCopiedAll(false);
    setAnnouncement("");
  }

  const isMountedRef = React.useRef(true);
  const activeSessionRef = React.useRef({ sessionGen, isOpen });
  const fieldCopySeqRef = React.useRef(0);
  const dossierCopySeqRef = React.useRef(0);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyAllTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useLayoutEffect(() => {
    activeSessionRef.current = { sessionGen, isOpen };
    if (!isOpen) {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (copyAllTimerRef.current) {
        clearTimeout(copyAllTimerRef.current);
        copyAllTimerRef.current = null;
      }
    }
  }, [sessionGen, isOpen]);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (copyAllTimerRef.current) clearTimeout(copyAllTimerRef.current);
    };
  }, []);

  const clearTimersAndFeedback = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (copyAllTimerRef.current) {
      clearTimeout(copyAllTimerRef.current);
      copyAllTimerRef.current = null;
    }
    setCopiedFieldId(null);
    setCopyErrorFieldId(null);
    setCopiedAll(false);
    setAnnouncement("");
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      clearTimersAndFeedback();
    }
    onOpenChange(open);
  };

  const toggleFieldCheck = (fieldId: string) => {
    const nextState = !transferredFields[fieldId];
    const field = fields.find((f) => f.id === fieldId);
    setTransferredFields((prev) => ({ ...prev, [fieldId]: !prev[fieldId] }));
    if (field) {
      setAnnouncement(
        nextState
          ? `Marked ${field.label} as transferred.`
          : `Unmarked ${field.label}.`
      );
    }
  };

  const handleResetChecklist = () => {
    setTransferredFields({});
    setAnnouncement("Checklist reset. All transfer marks cleared.");
  };

  const handleCopyField = async (field: TransferrableField) => {
    const capturedSessionGen = activeSessionRef.current.sessionGen;
    const myCopySeq = ++fieldCopySeqRef.current;

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(field.value);
        if (
          !isMountedRef.current ||
          !activeSessionRef.current.isOpen ||
          activeSessionRef.current.sessionGen !== capturedSessionGen ||
          fieldCopySeqRef.current !== myCopySeq
        ) {
          return;
        }

        setCopiedFieldId(field.id);
        setCopyErrorFieldId(null);
        setAnnouncement(`${field.label} copied to clipboard.`);

        // Auto-check the transferred mark for convenience
        setTransferredFields((prev) => ({ ...prev, [field.id]: true }));

        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          if (
            !isMountedRef.current ||
            activeSessionRef.current.sessionGen !== capturedSessionGen ||
            fieldCopySeqRef.current !== myCopySeq
          ) {
            return;
          }
          setCopiedFieldId((current) => (current === field.id ? null : current));
        }, 2000);
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      if (
        !isMountedRef.current ||
        !activeSessionRef.current.isOpen ||
        activeSessionRef.current.sessionGen !== capturedSessionGen ||
        fieldCopySeqRef.current !== myCopySeq
      ) {
        return;
      }

      setCopyErrorFieldId(field.id);
      setCopiedFieldId(null);
      setAnnouncement(`Failed to copy ${field.label} to clipboard.`);

      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (
          !isMountedRef.current ||
          activeSessionRef.current.sessionGen !== capturedSessionGen ||
          fieldCopySeqRef.current !== myCopySeq
        ) {
          return;
        }
        setCopyErrorFieldId((current) => (current === field.id ? null : current));
      }, 2500);
    }
  };

  const handleCopyCompleteDossier = async () => {
    const textToCopy =
      compiledResult?.formattedNarrative ||
      fields.map((f) => `${f.label}:\n${f.value}`).join("\n\n");

    if (!textToCopy) return;

    const capturedSessionGen = activeSessionRef.current.sessionGen;
    const myDossierSeq = ++dossierCopySeqRef.current;

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        if (
          !isMountedRef.current ||
          !activeSessionRef.current.isOpen ||
          activeSessionRef.current.sessionGen !== capturedSessionGen ||
          dossierCopySeqRef.current !== myDossierSeq
        ) {
          return;
        }

        setCopiedAll(true);
        setAnnouncement("Complete factual narrative copied to clipboard.");

        // Mark narrative as transferred if present
        const narrativeField = fields.find((f) => f.isMultilined);
        if (narrativeField) {
          setTransferredFields((prev) => ({ ...prev, [narrativeField.id]: true }));
        }

        if (copyAllTimerRef.current) clearTimeout(copyAllTimerRef.current);
        copyAllTimerRef.current = setTimeout(() => {
          if (
            !isMountedRef.current ||
            activeSessionRef.current.sessionGen !== capturedSessionGen ||
            dossierCopySeqRef.current !== myDossierSeq
          ) {
            return;
          }
          setCopiedAll(false);
        }, 2000);
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      if (
        !isMountedRef.current ||
        !activeSessionRef.current.isOpen ||
        activeSessionRef.current.sessionGen !== capturedSessionGen ||
        dossierCopySeqRef.current !== myDossierSeq
      ) {
        return;
      }
      setAnnouncement("Failed to copy complete narrative to clipboard.");
    }
  };

  const transferredCount = fields.filter((f) => transferredFields[f.id]).length;
  const progressPercent =
    fields.length > 0 ? Math.round((transferredCount / fields.length) * 100) : 0;

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        {/* Semi-transparent backdrop overlay */}
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs transition-opacity data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none"
        />

        {/* Sliding Side Drawer Content */}
        <DialogPrimitive.Content
          role="dialog"
          aria-describedby="reporting-handoff-drawer-description"
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-full sm:max-w-lg md:max-w-xl flex-col border-l border-border bg-background p-0 shadow-2xl transition-transform ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right duration-300 motion-reduce:animate-none focus:outline-none",
            className
          )}
        >
          {/* 1. Accessible Drawer Header */}
          <div className="flex items-start justify-between border-b border-border p-5 sm:p-6 bg-card/60 gap-4">
            <div className="space-y-1.5 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-primary/40 bg-primary/10 text-primary text-xs font-semibold px-2.5 py-0.5 flex items-center gap-1.5"
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{channel ? channel.shortName : "Official Reporting"}</span>
                </Badge>
                {channel?.category && (
                  <Badge variant="secondary" className="text-xs">
                    {channel.category.replace(/_/g, " ")}
                  </Badge>
                )}
              </div>

              <DialogPrimitive.Title className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <span>Official Portal Submission Helper</span>
              </DialogPrimitive.Title>

              <DialogPrimitive.Description
                id="reporting-handoff-drawer-description"
                className="text-xs text-muted-foreground leading-relaxed"
              >
                Keep this helper open in your browser while entering your details on the official
                government portal. Copy factual identifiers field-by-field and track your progress.
              </DialogPrimitive.Description>
            </div>

            <DialogPrimitive.Close
              className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors shrink-0"
              aria-label="Close submission helper drawer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {/* 2. Scrollable Body Area */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {/* 2.1 Verified Official Link or Safe Contact Guidance (OFF-05, OOS-05) */}
            {channel?.officialUrl ? (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2.5 text-left">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <ExternalLink className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Verified Official Portal
                    </span>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {channel.governingAgency} • {channel.operatingHours}
                    </p>
                  </div>

                  {/* Clean verified external portal link with zero query params */}
                  <a
                    href={channel.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 shrink-0 shadow-xs transition-colors"
                    aria-label={`Open authentic ${channel.shortName} official portal in a new tab`}
                  >
                    <span>Open Official Portal</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5 text-left">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Info className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Direct Web Portal Not Applicable</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {channel?.officialContactGuidance ||
                    "Contact your financial institution's official 24x7 customer care or fraud desk directly."}
                </p>
                {channel?.helplineNumber && (
                  <div className="pt-1">
                    <a
                      href={`tel:${channel.helplineNumber}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-ring shrink-0 shadow-xs transition-colors"
                      aria-label={`Call ${channel.helplineNumber} helpline`}
                    >
                      <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Call {channel.helplineNumber}</span>
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* 2.2 Mandatory Non-Submission Status Notice (Correction E & OOS-05) */}
            <div
              role="status"
              aria-label="Non-Submission Status Disclosure"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-left space-y-1"
            >
              <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Mandatory Non-Submission Disclosure</span>
              </div>
              <p className="leading-relaxed text-amber-950 dark:text-amber-100">
                Scamfy is an educational cybersecurity triage utility and <strong>does NOT submit reports</strong> to government authorities or banks. Opening the official portal and copying fields does not register a complaint. You must paste each item into the official form and complete the submission process directly on the official portal.
              </p>
            </div>

            {/* 2.3 Interactive Transfer Checklist Progress Bar */}
            {fields.length > 0 && (
              <div className="rounded-xl border border-border bg-card/40 p-4 space-y-3 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-foreground">
                      Transfer Progress: {transferredCount} of {fields.length} fields ({progressPercent}%)
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Check off fields as you paste them into the government portal form.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetChecklist}
                      disabled={transferredCount === 0}
                      className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                      aria-label="Reset transferred checklist marks"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyCompleteDossier}
                      className="h-8 px-2.5 text-xs font-semibold flex items-center gap-1.5"
                      aria-label="Copy entire factual narrative to clipboard"
                    >
                      {copiedAll ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-700 dark:text-emerald-400">Copied All</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Narrative</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Progress bar line */}
                <div
                  className="h-1.5 w-full bg-muted rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Field transfer progress"
                >
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300 motion-reduce:duration-0"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* 2.4 Transferrable Field Copier Stack */}
            <div className="space-y-3 text-left">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Prepared Facts for Form Entry
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  {fields.length} {fields.length === 1 ? "field" : "fields"} available
                </span>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-2">
                  <FileText className="h-8 w-8 text-muted-foreground mx-auto" aria-hidden="true" />
                  <h4 className="text-sm font-semibold text-foreground">
                    No Prepared Details to Transfer
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                    No incident details or narrative payload were provided. Review and prepare your
                    factual narrative in the Complaint Payload Builder first.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {fields.map((field) => {
                    const isTransferred = Boolean(transferredFields[field.id]);
                    const isJustCopied = copiedFieldId === field.id;
                    const isCopyError = copyErrorFieldId === field.id;

                    return (
                      <div
                        key={field.id}
                        className={cn(
                          "rounded-xl border p-3.5 transition-all text-left space-y-2",
                          isTransferred
                            ? "border-emerald-500/40 bg-emerald-50/20 dark:bg-emerald-950/10"
                            : "border-border bg-card/60 hover:border-border/80"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {/* Checkbox toggle button */}
                            <button
                              type="button"
                              onClick={() => toggleFieldCheck(field.id)}
                              className="text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded shrink-0 transition-colors"
                              aria-label={
                                isTransferred
                                  ? `Unmark ${field.label} as transferred`
                                  : `Mark ${field.label} as transferred`
                              }
                            >
                              {isTransferred ? (
                                <CheckSquare
                                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Square className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>

                            <span className="text-xs font-bold text-foreground truncate">
                              {field.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Provenance Badge */}
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] px-1.5 py-0 font-medium",
                                field.provenanceType === "user" &&
                                "border-blue-500/40 bg-blue-500/10 text-blue-900 dark:text-blue-200",
                                field.provenanceType === "extracted" &&
                                "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
                                field.provenanceType === "regulatory" &&
                                "border-border bg-muted/60 text-foreground"
                              )}
                            >
                              {field.provenanceLabel}
                            </Badge>

                            {/* Copy Trigger */}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleCopyField(field)}
                              className="h-7 px-2 text-xs font-semibold flex items-center gap-1"
                              aria-label={`Copy ${field.label} to clipboard`}
                            >
                              {isJustCopied ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                                </>
                              ) : isCopyError ? (
                                <>
                                  <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                                  <span className="text-destructive">Failed</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Copy</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        {/* Value Display */}
                        {field.isMultilined ? (
                          <div className="rounded-lg border border-border bg-muted/30 p-2.5 max-h-36 overflow-y-auto font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
                            {field.value}
                          </div>
                        ) : (
                          <div className="rounded-md border border-border/80 bg-muted/20 px-2.5 py-1.5 font-mono text-xs text-foreground break-all select-all">
                            {field.value}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2.5 Procedural Limitations for Selected Agency */}
            {channel?.proceduralLimitations && channel.proceduralLimitations.length > 0 && (
              <div className="rounded-xl border border-border bg-card/60 p-4 space-y-2 text-left">
                <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Procedural Boundaries for {channel.shortName}</span>
                </h4>
                <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
                  {channel.proceduralLimitations.map((limitation, idx) => (
                    <li key={idx}>{limitation}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* 3. Screen Reader Live Announcement Region */}
          <div className="sr-only" aria-live="polite" role="status">
            {announcement}
          </div>

          {/* 4. Drawer Footer */}
          <div className="border-t border-border p-4 bg-card/60 flex flex-col sm:flex-row items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto text-xs min-h-[40px]"
            >
              Close Helper
            </Button>

            {channel?.officialUrl && (
              <a
                href={channel.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 min-h-[40px] shadow-xs transition-colors"
              >
                <span>Open {channel.shortName} (External)</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
