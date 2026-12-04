// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  ReportingHandoffDrawer,
  extractTransferrableFields,
} from "@/components/domain/reporting-handoff-drawer";
import { OFFICIAL_CHANNELS } from "@/lib/official-channels";
import type { ComplaintPayloadInput } from "@/lib/complaint-builder";

describe("ReportingHandoffDrawer Component (Task 5 — OFF-04, OFF-05, OOS-05)", () => {
  const samplePayloadInput: ComplaintPayloadInput = {
    incidentDate: "2026-10-10",
    incidentTime: "14:30 IST",
    estimatedLossInr: 50000,
    paymentMode: "UPI",
    transactionUtr: "UTR987654321098",
    bankName: "HDFC Bank",
    platformUsed: "Telegram",
    victimStatement:
      "Suspect contacted me offering commission on hotel reviews. Transferred 50000 INR to merchant UPI.",
    targetChannelId: "CYBERCRIME_1930",
    suspectIdentifiers: [
      {
        type: "UPI VPA",
        value: "suspect.vpa@ybl",
        provenance: "EXTRACTED_BY_SCAN",
      },
      {
        type: "Phone",
        value: "+919876543210",
        provenance: "USER_PROVIDED",
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Drawer Rendering & Visibility", () => {
    it("renders accessible drawer with title, description, and channel badge when open", () => {
      const onOpenChange = vi.fn();
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={onOpenChange}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeDefined();
      expect(dialog.getAttribute("aria-describedby")).toBe("reporting-handoff-drawer-description");

      expect(screen.getByText("Official Portal Submission Helper")).toBeDefined();
      expect(screen.getByText("1930 / Cybercrime Portal")).toBeDefined();
    });

    it("does not render dialog content when isOpen is false", () => {
      const onOpenChange = vi.fn();
      render(
        <ReportingHandoffDrawer
          isOpen={false}
          onOpenChange={onOpenChange}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("triggers onOpenChange(false) when close button is clicked", () => {
      const onOpenChange = vi.fn();
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={onOpenChange}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const closeBtn = screen.getByRole("button", { name: /Close submission helper drawer/i });
      fireEvent.click(closeBtn);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("triggers onOpenChange(false) when footer Close Helper button is clicked", () => {
      const onOpenChange = vi.fn();
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={onOpenChange}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const closeHelperBtn = screen.getByRole("button", { name: "Close Helper" });
      fireEvent.click(closeHelperBtn);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe("Verified Official Links & Privacy Invariants (OOS-05)", () => {
    it("renders verified official portal link with noopener noreferrer and zero query params", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const officialLink = screen.getByRole("link", {
        name: /Open authentic 1930 \/ Cybercrime Portal official portal in a new tab/i,
      });

      expect(officialLink).toBeDefined();
      expect(officialLink.getAttribute("href")).toBe("https://cybercrime.gov.in/");
      expect(officialLink.getAttribute("target")).toBe("_blank");
      expect(officialLink.getAttribute("rel")).toBe("noopener noreferrer");

      // STRICT PRIVACY CHECK: Zero sensitive data or query strings in outbound link
      const href = officialLink.getAttribute("href") || "";
      expect(href).not.toContain("?");
      expect(href).not.toContain("UTR");
      expect(href).not.toContain("50000");
      expect(href).not.toContain("suspect");
    });

    it("renders DoT Chakshu portal link correctly with authentic destination", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CHAKSHU_DOT}
          payloadInput={samplePayloadInput}
        />
      );

      const chakshuLink = screen.getByRole("link", {
        name: /Open authentic Chakshu \(DoT\) official portal in a new tab/i,
      });

      expect(chakshuLink.getAttribute("href")).toBe("https://sancharsaathi.gov.in/");
      expect(chakshuLink.getAttribute("target")).toBe("_blank");
      expect(chakshuLink.getAttribute("rel")).toBe("noopener noreferrer");
    });

    it("handles channels without generic web portal URL (BANK_FRAUD_DESK) with safe contact guidance", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.BANK_FRAUD_DESK}
          payloadInput={samplePayloadInput}
        />
      );

      // Verify no broken or fabricated external portal link is rendered
      expect(
        screen.queryByRole("link", { name: /Open authentic .* official portal/i })
      ).toBeNull();

      expect(screen.getByText("Direct Web Portal Not Applicable")).toBeDefined();
      expect(
        screen.getByText(
          /Use the verified 24x7 fraud reporting telephone number printed on the back of your physical debit\/credit card/i
        )
      ).toBeDefined();
    });

    it("displays procedural limitations of the selected authority", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      expect(
        screen.getByText(/Procedural Boundaries for 1930 \/ Cybercrime Portal/i)
      ).toBeDefined();
      expect(
        screen.getByText(/Calling 1930 triggers inter-bank alerts via CFCFRMS to attempt debit holds/i)
      ).toBeDefined();
    });
  });

  describe("Mandatory Non-Submission Disclosure (Correction E)", () => {
    it("prominently renders non-submission disclosure notice", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const disclosure = screen.getByRole("status", { name: "Non-Submission Status Disclosure" });
      expect(disclosure).toBeDefined();
      expect(disclosure.textContent).toContain("Mandatory Non-Submission Disclosure");
      expect(disclosure.textContent).toContain("does NOT submit reports");
      expect(disclosure.textContent).toContain(
        "You must paste each item into the official form and complete the submission process directly on the official portal"
      );
    });
  });

  describe("Field Extraction & Presentation", () => {
    it("extracts only populated fields from input and compiled payload", () => {
      const extracted = extractTransferrableFields(samplePayloadInput);
      expect(extracted.length).toBeGreaterThanOrEqual(6);

      const labels = extracted.map((f) => f.label);
      expect(labels).toContain("Transaction Ref / UTR");
      expect(labels).toContain("Incident Date & Time");
      expect(labels).toContain("Estimated Financial Loss");
      expect(labels).toContain("Payment Mode");
      expect(labels).toContain("Victim Bank");
      expect(labels).toContain("Contact Platform / Channel");
      expect(labels).toContain("Suspect UPI VPA");
      expect(labels).toContain("Factual Incident Narrative");
    });

    it("renders individual field cards with distinct provenance badges", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      // Verify UTR card and User-Reported badge
      expect(screen.getByText("Transaction Ref / UTR")).toBeDefined();
      expect(screen.getAllByText("UTR987654321098").length).toBeGreaterThanOrEqual(1);

      // Verify Suspect Identifier with Extracted Technical Indicator badge
      expect(screen.getByText("Suspect UPI VPA")).toBeDefined();
      expect(screen.getAllByText("suspect.vpa@ybl").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Extracted by System Scan/i).length).toBeGreaterThanOrEqual(1);

      // Verify Narrative field is displayed
      expect(screen.getByText("Factual Incident Narrative")).toBeDefined();
    });

    it("renders empty state gracefully when no payload fields exist", () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={undefined}
        />
      );

      expect(screen.getByText("No Prepared Details to Transfer")).toBeDefined();
      expect(screen.getByText("0 fields available")).toBeDefined();
    });
  });

  describe("Clipboard Actions & Announcements", () => {
    it("copies single field value to clipboard with tactile feedback and live region announcement", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: { writeText: writeTextMock },
      });

      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const copyUtrBtn = screen.getByRole("button", {
        name: "Copy Transaction Ref / UTR to clipboard",
      });

      await act(async () => {
        fireEvent.click(copyUtrBtn);
      });

      expect(writeTextMock).toHaveBeenCalledWith("UTR987654321098");

      // Verify Copied state
      expect(screen.getByText("Copied")).toBeDefined();

      // Verify screen reader announcement
      const liveRegion = screen.getByText("Transaction Ref / UTR copied to clipboard.");
      expect(liveRegion).toBeDefined();

      // Verify transferred checkbox was automatically checked
      const unmarkUtrBtn = screen.getByRole("button", {
        name: "Unmark Transaction Ref / UTR as transferred",
      });
      expect(unmarkUtrBtn).toBeDefined();
    });

    it("handles clipboard rejection gracefully with failure feedback", async () => {
      const writeTextMock = vi.fn().mockRejectedValue(new Error("Clipboard denied"));
      Object.assign(navigator, {
        clipboard: { writeText: writeTextMock },
      });

      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const copyUtrBtn = screen.getByRole("button", {
        name: "Copy Transaction Ref / UTR to clipboard",
      });

      await act(async () => {
        fireEvent.click(copyUtrBtn);
      });

      expect(screen.getByText("Failed")).toBeDefined();
      expect(screen.getByText("Failed to copy Transaction Ref / UTR to clipboard.")).toBeDefined();
    });

    it("copies complete factual narrative with bulk copy action", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: { writeText: writeTextMock },
      });

      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const copyNarrativeBtn = screen.getByRole("button", {
        name: "Copy entire factual narrative to clipboard",
      });

      await act(async () => {
        fireEvent.click(copyNarrativeBtn);
      });

      expect(writeTextMock).toHaveBeenCalled();
      const firstCall = writeTextMock.mock.calls[0];
      expect(firstCall).toBeDefined();
      expect(firstCall?.[0]).toContain("FACTUAL INCIDENT STATEMENT");
      expect(screen.getByText("Complete factual narrative copied to clipboard.")).toBeDefined();
    });
  });

  describe("Interactive Transfer Checklist", () => {
    it("tracks transferred count, calculates progress percentage, and allows reset", async () => {
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      // Initial progress: 0 transferred
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();

      // Check the UTR field
      const utrCheckBtn = screen.getByRole("button", {
        name: "Mark Transaction Ref / UTR as transferred",
      });
      fireEvent.click(utrCheckBtn);

      // Progress increases to 1 transferred
      expect(screen.getByText(/Transfer Progress: 1 of \d+ fields/i)).toBeDefined();

      // Uncheck the UTR field
      const utrUncheckBtn = screen.getByRole("button", {
        name: "Unmark Transaction Ref / UTR as transferred",
      });
      fireEvent.click(utrUncheckBtn);
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();

      // Check again and test reset button
      fireEvent.click(screen.getByRole("button", { name: "Mark Transaction Ref / UTR as transferred" }));
      expect(screen.getByText(/Transfer Progress: 1 of \d+ fields/i)).toBeDefined();

      const resetBtn = screen.getByRole("button", { name: "Reset transferred checklist marks" });
      fireEvent.click(resetBtn);
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();
    });

    it("resets transient copy feedback when closed programmatically via isOpen prop", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const { rerender } = render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      const copyUtrBtn = screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" });
      await act(async () => {
        fireEvent.click(copyUtrBtn);
      });
      expect(screen.getByText("Transaction Ref / UTR copied to clipboard.")).toBeDefined();

      // Close programmatically (parent sets isOpen=false without triggering onOpenChange)
      rerender(
        <ReportingHandoffDrawer
          isOpen={false}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      // Reopen programmatically and verify transient copy feedback is cleared
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();
    });

    it("resets checklist and copy state when channel or payload changes while open", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const { rerender } = render(
        <React.StrictMode>
          <ReportingHandoffDrawer
            isOpen={true}
            onOpenChange={vi.fn()}
            channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
            payloadInput={samplePayloadInput}
          />
        </React.StrictMode>
      );

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
      });
      expect(screen.getByText(/Transfer Progress: 1 of \d+ fields/i)).toBeDefined();

      // Switch channel while open
      rerender(
        <React.StrictMode>
          <ReportingHandoffDrawer
            isOpen={true}
            onOpenChange={vi.fn()}
            channel={OFFICIAL_CHANNELS.CHAKSHU_DOT}
            payloadInput={samplePayloadInput}
          />
        </React.StrictMode>
      );
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();

      // Replace payload while open
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
      });
      expect(screen.getByText(/Transfer Progress: 1 of \d+ fields/i)).toBeDefined();

      rerender(
        <React.StrictMode>
          <ReportingHandoffDrawer
            isOpen={true}
            onOpenChange={vi.fn()}
            channel={OFFICIAL_CHANNELS.CHAKSHU_DOT}
            payloadInput={{ ...samplePayloadInput, transactionUtr: "UTR000111222333" }}
          />
        </React.StrictMode>
      );
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();
      expect(screen.getAllByText("UTR000111222333").length).toBeGreaterThanOrEqual(1);
    });

    it("ignores late clipboard resolution after drawer closes", async () => {
      let resolveClipboard!: () => void;
      const pendingPromise = new Promise<void>((res) => {
        resolveClipboard = res;
      });
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: vi.fn().mockReturnValue(pendingPromise) },
        configurable: true,
      });

      const { rerender } = render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));

      // Close before promise resolves
      rerender(
        <ReportingHandoffDrawer
          isOpen={false}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      await act(async () => {
        resolveClipboard();
      });

      // Reopen and verify no stale copied announcement or auto-checked item leaked
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();
    });

    it("ignores late clipboard resolution and late rejection after close and reopen before settlement", async () => {
      let resolveFirst!: () => void;
      let rejectSecond!: (err: Error) => void;
      const firstPromise = new Promise<void>((res) => {
        resolveFirst = res;
      });
      const secondPromise = new Promise<void>((_, rej) => {
        rejectSecond = rej;
      });
      const writeTextMock = vi
        .fn()
        .mockReturnValueOnce(firstPromise)
        .mockReturnValueOnce(secondPromise);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const { rerender } = render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      // Start copy in session 1
      fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));

      // Close AND immediately reopen (session 2) BEFORE firstPromise resolves
      rerender(
        <ReportingHandoffDrawer
          isOpen={false}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      // Settle session 1 promise while session 2 is open
      await act(async () => {
        resolveFirst();
      });
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();

      // Start copy in session 2, close+reopen (session 3), then reject session 2 promise
      fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
      rerender(
        <ReportingHandoffDrawer
          isOpen={false}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      await act(async () => {
        rejectSecond(new Error("Late rejection"));
      });
      expect(screen.queryByText("Failed to copy Transaction Ref / UTR to clipboard.")).toBeNull();
    });

    it("ignores late clipboard resolution after channel switch or payload replacement while open", async () => {
      let resolveChannelCopy!: () => void;
      let resolvePayloadCopy!: () => void;
      const p1 = new Promise<void>((res) => {
        resolveChannelCopy = res;
      });
      const p2 = new Promise<void>((res) => {
        resolvePayloadCopy = res;
      });
      const writeTextMock = vi.fn().mockReturnValueOnce(p1).mockReturnValueOnce(p2);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const { rerender } = render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CHAKSHU_DOT}
          payloadInput={samplePayloadInput}
        />
      );
      await act(async () => {
        resolveChannelCopy();
      });
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();

      // Now test payload replacement before resolution
      fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
      rerender(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={vi.fn()}
          channel={OFFICIAL_CHANNELS.CHAKSHU_DOT}
          payloadInput={{ ...samplePayloadInput, transactionUtr: "UTR777888999000" }}
        />
      );
      await act(async () => {
        resolvePayloadCopy();
      });
      expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();
      expect(screen.getByText(/Transfer Progress: 0 of \d+ fields \(0%\)/i)).toBeDefined();
    });

    it("handles out-of-order clipboard resolution and rapid repeated copy timers safely", async () => {
      vi.useFakeTimers();
      try {
        let resolveSlow!: () => void;
        let resolveFast!: () => void;
        const slowPromise = new Promise<void>((res) => {
          resolveSlow = res;
        });
        const fastPromise = new Promise<void>((res) => {
          resolveFast = res;
        });
        const writeTextMock = vi
          .fn()
          .mockReturnValueOnce(slowPromise)
          .mockReturnValueOnce(fastPromise);
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: writeTextMock },
          configurable: true,
        });

        render(
          <ReportingHandoffDrawer
            isOpen={true}
            onOpenChange={vi.fn()}
            channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
            payloadInput={samplePayloadInput}
          />
        );

        // Request 1 (slow) on UTR, then Request 2 (fast) on Incident Date & Time
        fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
        fireEvent.click(screen.getByRole("button", { name: "Copy Incident Date & Time to clipboard" }));

        await act(async () => {
          resolveFast();
        });
        expect(screen.getByText("Incident Date & Time copied to clipboard.")).toBeDefined();

        // Advance 1500ms, then resolve stale slowPromise — must NOT overwrite or reset timer
        act(() => {
          vi.advanceTimersByTime(1500);
        });
        await act(async () => {
          resolveSlow();
        });
        expect(screen.getByText("Incident Date & Time copied to clipboard.")).toBeDefined();
        expect(screen.queryByText("Transaction Ref / UTR copied to clipboard.")).toBeNull();

        // Advance remaining 500ms -> fast timer clears Copied state cleanly
        act(() => {
          vi.advanceTimersByTime(500);
        });
        expect(screen.queryByText("Copied")).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("supports Escape key dismissal via onOpenChange(false)", () => {
      const onOpenChange = vi.fn();
      render(
        <ReportingHandoffDrawer
          isOpen={true}
          onOpenChange={onOpenChange}
          channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
          payloadInput={samplePayloadInput}
        />
      );

      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("ignores late clipboard resolution and rejection after unmount without warnings", async () => {
      let resolveCopy!: () => void;
      let rejectDossier!: (err: Error) => void;
      const writeTextMock = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise<void>((resolve) => {
              resolveCopy = resolve;
            })
        )
        .mockImplementationOnce(
          () =>
            new Promise<void>((_, reject) => {
              rejectDossier = reject;
            })
        );
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
        writable: true,
      });

      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const { unmount } = render(
          <ReportingHandoffDrawer
            isOpen={true}
            onOpenChange={vi.fn()}
            channel={OFFICIAL_CHANNELS.CYBERCRIME_1930}
            payloadInput={samplePayloadInput}
          />
        );

        fireEvent.click(screen.getByRole("button", { name: "Copy Transaction Ref / UTR to clipboard" }));
        fireEvent.click(screen.getByRole("button", { name: "Copy entire factual narrative to clipboard" }));

        unmount();

        await act(async () => {
          resolveCopy();
          rejectDossier(new Error("unmounted reject"));
          await Promise.resolve();
        });

        expect(consoleErrorSpy).not.toHaveBeenCalled();
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
