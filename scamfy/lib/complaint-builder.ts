/**
 * Scamfy — Factual Complaint Payload Builder (OFF-04, UX-01, UX-04)
 *
 * Compiles victim statements, financial transactions, suspect identifiers,
 * and regulatory notes into standardized, purely factual incident payloads.
 *
 * Core Guarantees:
 * - Pure and deterministic: no side effects, zero mutation, immutable data.
 * - Strict provenance separation: cleanly demarcates User-Reported Facts,
 *   Extracted Technical Identifiers, and Verified Regulatory Notes.
 * - Labels transaction identifiers as user-provided or extracted.
 * - Objective, non-defamatory tone: zero unsupported accusations or claims of guilt.
 * - Never invents facts, amounts, dates, or legal conclusions.
 * - Sanitizes control characters and malformed inputs safely.
 */

import {
  OFFICIAL_CHANNELS,
  type OfficialChannelId,
  type OfficialChannel,
} from "@/lib/official-channels";

export type PaymentMethod =
  | "UPI"
  | "IMPS"
  | "NEFT"
  | "RTGS"
  | "CARD"
  | "WALLET"
  | "NETBANKING"
  | "CRYPTO"
  | "CASH"
  | "OTHER";

export type IdentifierProvenance = "USER_PROVIDED" | "EXTRACTED_BY_SCAN";

export interface ComplaintIdentifierInput {
  readonly type: string;
  readonly value: string;
  readonly provenance: IdentifierProvenance;
  readonly label?: string;
}

export interface ComplaintPayloadInput {
  readonly incidentDate?: string;
  readonly incidentTime?: string;
  readonly estimatedLossInr?: number;
  readonly paymentMode?: PaymentMethod | string;
  readonly transactionUtr?: string;
  readonly suspectIdentifiers?: readonly ComplaintIdentifierInput[];
  readonly platformUsed?: string;
  readonly victimStatement: string;
  readonly targetChannelId?: OfficialChannelId;
  readonly bankName?: string;
  readonly referenceNumbers?: readonly string[];
  readonly generatedAt?: string;
}

export interface StructuredIdentifier {
  readonly type: string;
  readonly value: string;
  readonly provenance: IdentifierProvenance;
  readonly provenanceLabel: string;
}

export interface ComplaintPayloadResult {
  readonly formattedNarrative: string;
  readonly dossierText: string;
  readonly userReportedFacts: readonly string[];
  readonly technicalIdentifiers: readonly StructuredIdentifier[];
  readonly regulatoryNotes: readonly string[];
  readonly summaryMetadata: {
    readonly lossFormatted?: string;
    readonly paymentMode?: string;
    readonly incidentTimestamp?: string;
    readonly platform?: string;
    readonly identifierCount: number;
    readonly targetAgency?: string;
  };
}

/**
 * Sanitizes input strings to strip dangerous control characters while preserving readable text and formatting.
 */
function sanitizeText(input: string | undefined): string {
  if (!input) return "";
  // Strip null bytes and non-printable control characters except newline and tab
  return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
}

/**
 * Formats a currency amount into Indian Rupee representation (e.g. ₹50,000).
 */
function formatInr(amount: number | undefined): string | undefined {
  if (amount === undefined || isNaN(amount) || amount < 0) {
    return undefined;
  }
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

/**
 * Pure, deterministic function to compile factual incident facts into a standardized complaint narrative and dossier.
 *
 * @param params - Validated input facts provided by the victim or extracted during triage
 * @returns Standardized complaint narrative, plain-text dossier, and structured provenance breakdown
 */
export function buildFactualComplaintPayload(
  params: ComplaintPayloadInput
): ComplaintPayloadResult {
  const sanitizedStatement = sanitizeText(params.victimStatement);
  const sanitizedDate = sanitizeText(params.incidentDate);
  const sanitizedTime = sanitizeText(params.incidentTime);
  const sanitizedPlatform = sanitizeText(params.platformUsed);
  const sanitizedPaymentMode = sanitizeText(params.paymentMode);
  const sanitizedUtr = sanitizeText(params.transactionUtr);
  const sanitizedBankName = sanitizeText(params.bankName);
  const formattedLoss = formatInr(params.estimatedLossInr);

  // 1. Compile User-Reported Facts
  const userFacts: string[] = [];

  if (sanitizedDate || sanitizedTime) {
    const timestampStr = [sanitizedDate, sanitizedTime].filter(Boolean).join(" at ");
    userFacts.push(`Incident Date & Time: ${timestampStr} (User-Reported)`);
  }

  if (formattedLoss) {
    userFacts.push(`Reported Financial Loss: ${formattedLoss} INR (User-Reported)`);
  }

  if (sanitizedPaymentMode) {
    userFacts.push(`Payment Method Used: ${sanitizedPaymentMode} (User-Reported)`);
  }

  if (sanitizedBankName) {
    userFacts.push(`Victim Account Bank: ${sanitizedBankName} (User-Reported)`);
  }

  if (sanitizedPlatform) {
    userFacts.push(`Communication Platform: ${sanitizedPlatform} (User-Reported)`);
  }

  if (sanitizedStatement) {
    userFacts.push(`Factual Narrative Account: "${sanitizedStatement}"`);
  }

  // 2. Compile Technical Identifiers with Provenance Demarcation
  const identifiers: StructuredIdentifier[] = [];

  // Add explicit transaction UTR if provided
  if (sanitizedUtr) {
    identifiers.push({
      type: "Transaction Reference (UTR)",
      value: sanitizedUtr,
      provenance: "USER_PROVIDED",
      provenanceLabel: "User-Provided (from Bank Receipt / SMS)",
    });
  }

  // Add suspect identifiers
  if (params.suspectIdentifiers && Array.isArray(params.suspectIdentifiers)) {
    params.suspectIdentifiers.forEach((id) => {
      const sanitizedVal = sanitizeText(id.value);
      const sanitizedType = sanitizeText(id.type);
      if (sanitizedVal && sanitizedType) {
        const provenanceLabel =
          id.provenance === "EXTRACTED_BY_SCAN"
            ? "Extracted by System Scan (Unverified Third-Party Identifier)"
            : "User-Provided (from Communication Records)";

        identifiers.push({
          type: sanitizedType,
          value: sanitizedVal,
          provenance: id.provenance,
          provenanceLabel,
        });
      }
    });
  }

  // 3. Compile Verified Regulatory Context & Channel Notes
  const regulatoryNotes: string[] = [];
  let targetChannel: OfficialChannel | undefined = undefined;

  if (params.targetChannelId && OFFICIAL_CHANNELS[params.targetChannelId]) {
    targetChannel = OFFICIAL_CHANNELS[params.targetChannelId];
    regulatoryNotes.push(
      `Designated Reporting Route: ${targetChannel.name} (${targetChannel.governingAgency})`
    );
    if (targetChannel.helplineNumber) {
      regulatoryNotes.push(`Statutory Helpline: ${targetChannel.helplineNumber}`);
    }
    if (targetChannel.officialUrl) {
      regulatoryNotes.push(`Verified Portal URL: ${targetChannel.officialUrl}`);
    }
  }

  // Add standard regulatory procedural safeguards
  regulatoryNotes.push(
    "Citizen Financial Cyber Fraud Reporting Management System (CFCFRMS) Protocol: Calling 1930 initiates inter-bank alerts to attempt transaction holds. Freezing or recovery is dependent on recipient account balances and police/court disposal orders; fund recovery is not guaranteed."
  );
  regulatoryNotes.push(
    "Procedural Notice: Under Indian cybercrime reporting procedures, initial helpline intake (1930) or portal acknowledgment does not constitute an automatic FIR. Formal registration and investigation proceed pursuant to official police verification."
  );

  // 4. Generate Clean Standardized Narrative (for form paste)
  const narrativeLines: string[] = [];

  narrativeLines.push("FACTUAL INCIDENT STATEMENT");
  narrativeLines.push("--------------------------");
  narrativeLines.push(
    "The following factual account is compiled from records provided by the reporting individual for submission to official law enforcement / regulatory authorities. This statement contains objective facts and does not assert legal determinations of guilt."
  );
  narrativeLines.push("");

  narrativeLines.push("[1. INCIDENT PARTICULARS]");
  if (sanitizedDate || sanitizedTime) {
    narrativeLines.push(`- Date/Time: ${[sanitizedDate, sanitizedTime].filter(Boolean).join(" at ")}`);
  }
  if (formattedLoss) {
    narrativeLines.push(`- Loss Amount: ${formattedLoss}`);
  }
  if (sanitizedPaymentMode) {
    narrativeLines.push(`- Payment Mode: ${sanitizedPaymentMode}`);
  }
  if (sanitizedPlatform) {
    narrativeLines.push(`- Initial Contact Vector: ${sanitizedPlatform}`);
  }
  narrativeLines.push("");

  narrativeLines.push("[2. DETAILED FACTUAL ACCOUNT]");
  narrativeLines.push(sanitizedStatement || "No descriptive statement provided by the reporting individual.");
  narrativeLines.push("");

  if (identifiers.length > 0) {
    narrativeLines.push("[3. RECORDED TECHNICAL IDENTIFIERS]");
    identifiers.forEach((ident) => {
      narrativeLines.push(`- ${ident.type}: ${ident.value} [Provenance: ${ident.provenanceLabel}]`);
    });
    narrativeLines.push("");
  }

  narrativeLines.push("[4. LEGAL & SYSTEM NOTICE]");
  narrativeLines.push(
    "This document has been prepared with Scamfy assistance for factual presentation to official authorities. Opening a portal or copying this text does not file a complaint. The user must complete submission directly on the official channel."
  );

  const formattedNarrative = narrativeLines.join("\n");

  // 5. Generate Full Plain-Text Dossier (for .txt file download)
  const dossierLines: string[] = [];
  const exportTimestamp = params.generatedAt || new Date().toISOString();

  dossierLines.push("================================================================================");
  dossierLines.push("                SCAMFY OFFICIAL INCIDENT COMPLAINT DOSSIER                      ");
  dossierLines.push("                 Prepared for Official Law Enforcement Intake                   ");
  dossierLines.push("================================================================================");
  dossierLines.push(`Dossier Generated: ${exportTimestamp}`);
  if (targetChannel) {
    dossierLines.push(`Target Agency:     ${targetChannel.governingAgency}`);
    dossierLines.push(`Target Channel:    ${targetChannel.name}`);
  }
  dossierLines.push("--------------------------------------------------------------------------------");
  dossierLines.push("");

  dossierLines.push("SECTION I: USER-REPORTED INCIDENT PARTICULARS");
  dossierLines.push("---------------------------------------------");
  userFacts.forEach((fact) => dossierLines.push(`* ${fact}`));
  dossierLines.push("");

  dossierLines.push("SECTION II: TECHNICAL IDENTIFIERS & EVIDENCE INVENTORY");
  dossierLines.push("------------------------------------------------------");
  if (identifiers.length === 0) {
    dossierLines.push("No technical identifiers or transaction references were recorded.");
  } else {
    identifiers.forEach((ident, idx) => {
      dossierLines.push(`${idx + 1}. Identifier Type: ${ident.type}`);
      dossierLines.push(`   Recorded Value:  ${ident.value}`);
      dossierLines.push(`   Data Provenance: ${ident.provenanceLabel}`);
      dossierLines.push("");
    });
  }

  dossierLines.push("SECTION III: FACTUAL INCIDENT NARRATIVE");
  dossierLines.push("---------------------------------------");
  dossierLines.push(sanitizedStatement || "[No written statement provided]");
  dossierLines.push("");

  dossierLines.push("SECTION IV: REGULATORY NOTICES & PROCEDURAL BOUNDARIES");
  dossierLines.push("------------------------------------------------------");
  regulatoryNotes.forEach((note) => dossierLines.push(`- ${note}`));
  dossierLines.push("");

  dossierLines.push("================================================================================");
  dossierLines.push("MANDATORY NOTICE: Generating or downloading this dossier does NOT submit a      ");
  dossierLines.push("formal complaint. You must present or upload this document directly to the      ");
  dossierLines.push("official Cybercrime Reporting Portal (cybercrime.gov.in) or your bank fraud desk.");
  dossierLines.push("================================================================================");

  const dossierText = dossierLines.join("\n");

  return {
    formattedNarrative,
    dossierText,
    userReportedFacts: Object.freeze(userFacts),
    technicalIdentifiers: Object.freeze(identifiers),
    regulatoryNotes: Object.freeze(regulatoryNotes),
    summaryMetadata: {
      lossFormatted: formattedLoss,
      paymentMode: sanitizedPaymentMode || undefined,
      incidentTimestamp: [sanitizedDate, sanitizedTime].filter(Boolean).join(" ") || undefined,
      platform: sanitizedPlatform || undefined,
      identifierCount: identifiers.length,
      targetAgency: targetChannel?.governingAgency,
    },
  };
}
