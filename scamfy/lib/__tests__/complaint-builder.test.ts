import { describe, it, expect } from "vitest";
import {
  buildFactualComplaintPayload,
  type ComplaintPayloadInput,
} from "@/lib/complaint-builder";

describe("Factual Complaint Payload Builder (OFF-04, UX-01, UX-04)", () => {
  const sampleInput: ComplaintPayloadInput = {
    incidentDate: "2026-10-10",
    incidentTime: "14:30 IST",
    estimatedLossInr: 45000,
    paymentMode: "UPI",
    transactionUtr: "UTR987654321098",
    bankName: "State Bank of India",
    platformUsed: "Telegram",
    victimStatement:
      "I received a message offering a part-time review job. After completing initial tasks, I was asked to transfer funds to a merchant UPI ID to unlock earnings. The funds were deducted from my account.",
    targetChannelId: "CYBERCRIME_1930",
    suspectIdentifiers: [
      {
        type: "UPI VPA",
        value: "suspect.merchant@ybl",
        provenance: "EXTRACTED_BY_SCAN",
      },
      {
        type: "Phone Number",
        value: "+919876543210",
        provenance: "USER_PROVIDED",
      },
    ],
    generatedAt: "2026-10-10T14:30:00.000Z",
  };

  it("is pure and deterministic: returns identical results for identical inputs", () => {
    const result1 = buildFactualComplaintPayload(sampleInput);
    const result2 = buildFactualComplaintPayload(sampleInput);

    expect(result1.formattedNarrative).toBe(result2.formattedNarrative);
    expect(result1.dossierText).toBe(result2.dossierText);
    expect(result1.summaryMetadata).toEqual(result2.summaryMetadata);
  });

  it("cleanly demarcates User-Reported Facts from Extracted Identifiers and Regulatory Notes", () => {
    const result = buildFactualComplaintPayload(sampleInput);

    // 1. User-Reported Facts
    expect(result.userReportedFacts.length).toBeGreaterThan(0);
    expect(
      result.userReportedFacts.some((f) => f.includes("Reported Financial Loss: ₹45,000 INR (User-Reported)"))
    ).toBe(true);
    expect(
      result.userReportedFacts.some((f) => f.includes("Payment Method Used: UPI (User-Reported)"))
    ).toBe(true);
    expect(
      result.userReportedFacts.some((f) => f.includes("Communication Platform: Telegram (User-Reported)"))
    ).toBe(true);

    // 2. Technical Identifiers with Provenance
    expect(result.technicalIdentifiers.length).toBe(3); // UTR + 2 suspect identifiers
    const utrIdentifier = result.technicalIdentifiers.find((i) => i.value === "UTR987654321098");
    expect(utrIdentifier).toBeDefined();
    expect(utrIdentifier?.provenance).toBe("USER_PROVIDED");
    expect(utrIdentifier?.provenanceLabel).toContain("User-Provided");

    const upiIdentifier = result.technicalIdentifiers.find((i) => i.value === "suspect.merchant@ybl");
    expect(upiIdentifier).toBeDefined();
    expect(upiIdentifier?.provenance).toBe("EXTRACTED_BY_SCAN");
    expect(upiIdentifier?.provenanceLabel).toContain("Extracted by System Scan");

    // 3. Regulatory Notes
    expect(result.regulatoryNotes.length).toBeGreaterThan(0);
    expect(
      result.regulatoryNotes.some((n) => n.includes("National Cyber Crime Reporting Portal & 1930 Helpline"))
    ).toBe(true);
    expect(
      result.regulatoryNotes.some((n) => n.includes("CFCFRMS"))
    ).toBe(true);
  });

  it("uses objective, non-defamatory wording and asserts zero claims of legal guilt", () => {
    const result = buildFactualComplaintPayload(sampleInput);

    // Factual statement checks
    expect(result.formattedNarrative).toContain("FACTUAL INCIDENT STATEMENT");
    expect(result.formattedNarrative).toContain(
      "does not assert legal determinations of guilt"
    );

    // Must not contain inflammatory accusations of guilt
    expect(result.formattedNarrative).not.toContain("convicted criminal");
    expect(result.formattedNarrative).not.toContain("fraudulent scammer guilty");
  });

  it("handles missing or omitted fields gracefully without fabricating data", () => {
    const minimalInput: ComplaintPayloadInput = {
      victimStatement: "Money was transferred without authorization.",
    };

    const result = buildFactualComplaintPayload(minimalInput);

    expect(result.formattedNarrative).toBeDefined();
    expect(result.dossierText).toBeDefined();
    expect(result.summaryMetadata.lossFormatted).toBeUndefined();
    expect(result.summaryMetadata.paymentMode).toBeUndefined();
    expect(result.summaryMetadata.incidentTimestamp).toBeUndefined();
    expect(result.summaryMetadata.identifierCount).toBe(0);

    // Ensure it does not invent placeholders like "None" or "Unknown Date"
    expect(result.formattedNarrative).not.toContain("Loss Amount: ₹0");
    expect(result.formattedNarrative).toContain("Money was transferred without authorization.");
  });

  it("sanitizes control characters and null bytes safely", () => {
    const inputWithControlChars: ComplaintPayloadInput = {
      victimStatement: "Statement with null byte\x00 and control \x1F characters.",
      platformUsed: "Telegram\x00\x07",
      transactionUtr: "UTR123\x08456",
    };

    const result = buildFactualComplaintPayload(inputWithControlChars);

    expect(result.formattedNarrative).not.toContain("\x00");
    expect(result.formattedNarrative).not.toContain("\x1F");
    expect(result.formattedNarrative).not.toContain("\x07");
    expect(result.formattedNarrative).toContain("Statement with null byte and control  characters.");
    expect(result.summaryMetadata.platform).toBe("Telegram");
  });

  it("formats Indian Rupee amounts accurately", () => {
    const input: ComplaintPayloadInput = {
      estimatedLossInr: 125000.75,
      victimStatement: "Loss of one lakh twenty five thousand.",
    };

    const result = buildFactualComplaintPayload(input);
    expect(result.summaryMetadata.lossFormatted).toBe("₹1,25,001");
  });

  it("embeds mandatory non-submission disclosures in both formatted narrative and dossier", () => {
    const result = buildFactualComplaintPayload(sampleInput);

    // Formatted Narrative Disclosure
    expect(result.formattedNarrative).toContain(
      "Opening a portal or copying this text does not file a complaint. The user must complete submission directly on the official channel."
    );

    // Plain-Text Dossier Disclosure
    expect(result.dossierText).toContain(
      "MANDATORY NOTICE: Generating or downloading this dossier does NOT submit a"
    );
    expect(result.dossierText).toContain(
      "You must present or upload this document directly to the"
    );
  });
});
