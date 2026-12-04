// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ComplaintPayloadModal } from "@/components/domain/complaint-payload-modal";
import { OFFICIAL_CHANNELS } from "@/lib/official-channels";
import type { ComplaintPayloadInput } from "@/lib/complaint-builder";

describe("ComplaintPayloadModal Component (OFF-04, UX-01, UX-04)", () => {
  const sampleInput: ComplaintPayloadInput = {
    incidentDate: "2026-10-10",
    incidentTime: "14:30 IST",
    estimatedLossInr: 50000,
    paymentMode: "UPI",
    transactionUtr: "UTR987654321098",
    bankName: "HDFC Bank",
    platformUsed: "Telegram",
    victimStatement: "Suspect contacted me offering commission on hotel reviews. Transferred 50000 INR to merchant UPI.",
    targetChannelId: "CYBERCRIME_1930",
    suspectIdentifiers: [
      {
        type: "UPI VPA",
        value: "suspect.vpa@ybl",
        provenance: "EXTRACTED_BY_SCAN",
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders accessible modal with title, description, and provenance badges when open", () => {
    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
      />
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute("aria-describedby")).toBe("complaint-payload-description");

    expect(
      screen.getByText(/Formal Incident Narrative \(Review Before Authorization\)/i)
    ).toBeDefined();

    // Check provenance badges (specific badge text)
    expect(screen.getByText(/User-Reported Facts \(/i)).toBeDefined();
    expect(screen.getByText(/Technical Identifiers \(/i)).toBeDefined();
    expect(screen.getByText(/Verified Regulatory Notes \(/i)).toBeDefined();

    // Check loss badge
    expect(screen.getByText(/Loss: ₹50,000/i)).toBeDefined();
  });

  it("toggles between Narrative Statement and Full Evidence Dossier views", () => {
    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
      />
    );

    const narrativeBtn = screen.getByRole("button", { name: /Narrative Statement/i });
    const dossierBtn = screen.getByRole("button", { name: /Full Evidence Dossier \(\.txt\)/i });

    // Initially in narrative view
    expect(screen.getByText(/\[1\. INCIDENT PARTICULARS\]/i)).toBeDefined();

    // Switch to full dossier view
    fireEvent.click(dossierBtn);
    expect(screen.getByText(/SCAMFY OFFICIAL INCIDENT COMPLAINT DOSSIER/i)).toBeDefined();

    // Switch back to narrative
    fireEvent.click(narrativeBtn);
    expect(screen.getByText(/\[1\. INCIDENT PARTICULARS\]/i)).toBeDefined();
  });

  it("supports clipboard copying with tactile 2000ms feedback", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
      />
    );

    const copyBtn = screen.getByRole("button", { name: /Copy Narrative to Clipboard/i });

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock.mock.calls[0]?.[0]).toContain("FACTUAL INCIDENT STATEMENT");

    // Feedback shows copied message
    expect(screen.getByText(/Copied to Clipboard \(2000ms\)/i)).toBeDefined();
  });

  it("triggers client-side dossier file download", () => {
    const createObjectURLMock = vi.fn().mockReturnValue("blob:http://localhost:3000/mock-uuid");
    const revokeObjectURLMock = vi.fn();
    window.URL.createObjectURL = createObjectURLMock;
    window.URL.revokeObjectURL = revokeObjectURLMock;

    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
      />
    );

    const downloadBtn = screen.getByRole("button", { name: /Download Complaint Dossier as text file/i });

    act(() => {
      fireEvent.click(downloadBtn);
    });

    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Dossier Downloaded")).toBeDefined();
  });

  it("renders secure outbound official portal link without embedding complaint data in URL query params", () => {
    const onOpenChange = vi.fn();
    const onProceed = vi.fn();

    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
        onProceedToPortal={onProceed}
      />
    );

    const portalLink = screen.getByRole("link", {
      name: /Open 1930 \/ Cybercrime Portal official portal in a new tab/i,
    });

    expect(portalLink.getAttribute("href")).toBe("https://cybercrime.gov.in/");
    expect(portalLink.getAttribute("target")).toBe("_blank");
    expect(portalLink.getAttribute("rel")).toContain("noopener");
    expect(portalLink.getAttribute("rel")).toContain("noreferrer");

    // Security check: zero sensitive query params
    const href = portalLink.getAttribute("href") || "";
    expect(href).not.toContain("?");
    expect(href).not.toContain("statement");
    expect(href).not.toContain("UTR987654321098");

    fireEvent.click(portalLink);
    expect(onProceed).toHaveBeenCalledTimes(1);
  });

  it("prominently renders the Mandatory Submission Status Notice", () => {
    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
      />
    );

    const statusNotice = screen.getByRole("status");
    expect(statusNotice).toBeDefined();
    expect(statusNotice.textContent).toContain(
      "Opening the government portal or copying text does NOT submit a report"
    );
    expect(statusNotice.textContent).toContain(
      "You must paste or attach this information and submit your complaint directly"
    );
  });

  it("handles channels without an official URL gracefully by showing close action", () => {
    const onOpenChange = vi.fn();
    render(
      <ComplaintPayloadModal
        isOpen={true}
        onOpenChange={onOpenChange}
        payloadInput={sampleInput}
        officialChannel={OFFICIAL_CHANNELS.BANK_INTERNAL_GRIEVANCE}
      />
    );

    // Bank Internal Grievance has no officialUrl
    expect(screen.queryByRole("link", { name: /External/i })).toBeNull();
    const doneBtn = screen.getByRole("button", { name: /Done & Close Preview/i });
    expect(doneBtn).toBeDefined();

    fireEvent.click(doneBtn);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
