// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { OfficialReportingGateway } from "@/components/domain/official-reporting-gateway";
import { OFFICIAL_CHANNELS } from "@/lib/official-channels";

describe("OfficialReportingGateway Component (OFF-01, OFF-03, UX-01, UX-05)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders all 8 official reporting channels from the shared registry by default", () => {
    render(<OfficialReportingGateway />);

    expect(
      screen.getByRole("heading", { name: /Official Fraud Reporting & Regulatory Gateway/i })
    ).toBeDefined();

    // Verify all 8 channels appear in default "ALL" view
    Object.values(OFFICIAL_CHANNELS).forEach((channel) => {
      expect(screen.getByText(channel.name)).toBeDefined();
    });
  });

  it("filters channels by category tabs accurately", () => {
    render(<OfficialReportingGateway />);

    // 1. Telecom & Phishing category
    const telecomTab = screen.getByRole("tab", { name: /Telecom & Phishing/i });
    fireEvent.click(telecomTab);

    expect(screen.getByText(OFFICIAL_CHANNELS.CHAKSHU_DOT.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.BANK_FRAUD_DESK.name)).toBeNull();
    expect(screen.queryByText(OFFICIAL_CHANNELS.CYBERCRIME_1930.name)).toBeNull();

    // 2. Financial Fraud category
    const financialTab = screen.getByRole("tab", { name: /Financial Fraud/i });
    fireEvent.click(financialTab);

    expect(screen.getByText(OFFICIAL_CHANNELS.CYBERCRIME_1930.name)).toBeDefined();
    expect(screen.getByText(OFFICIAL_CHANNELS.BANK_FRAUD_DESK.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.CHAKSHU_DOT.name)).toBeNull();

    // 3. Lending & Deposits category
    const lendingTab = screen.getByRole("tab", { name: /Lending & Deposits/i });
    fireEvent.click(lendingTab);

    expect(screen.getByText(OFFICIAL_CHANNELS.RBI_SACHET.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.CYBERCRIME_1930.name)).toBeNull();

    // 4. Securities & Investments category
    const securitiesTab = screen.getByRole("tab", { name: /Securities & Investments/i });
    fireEvent.click(securitiesTab);

    expect(screen.getByText(OFFICIAL_CHANNELS.SEBI_SCORES.name)).toBeDefined();
    expect(screen.getByText(OFFICIAL_CHANNELS.SEBI_MI_PORTAL.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.BANK_FRAUD_DESK.name)).toBeNull();

    // 5. Bank Grievance & RBI category
    const bankGrievanceTab = screen.getByRole("tab", { name: /Bank Grievance & RBI/i });
    fireEvent.click(bankGrievanceTab);

    expect(screen.getByText(OFFICIAL_CHANNELS.BANK_INTERNAL_GRIEVANCE.name)).toBeDefined();
    expect(screen.getByText(OFFICIAL_CHANNELS.RBI_OMBUDSMAN.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.CHAKSHU_DOT.name)).toBeNull();
  });

  it("handles search queries and presents clear empty state with reset capability", () => {
    render(<OfficialReportingGateway />);

    const searchInput = screen.getByRole("searchbox", { name: /Search official reporting channels/i });
    fireEvent.change(searchInput, { target: { value: "Chakshu" } });

    expect(screen.getByText(OFFICIAL_CHANNELS.CHAKSHU_DOT.name)).toBeDefined();
    expect(screen.queryByText(OFFICIAL_CHANNELS.SEBI_SCORES.name)).toBeNull();

    // Search for non-existent keyword
    fireEvent.change(searchInput, { target: { value: "non_existent_agency_xyz" } });

    expect(screen.getByText(/No official channels matched your query/i)).toBeDefined();

    // Click Reset Filters & Search button
    const resetBtn = screen.getByRole("button", { name: /Reset Filters & Search/i });
    fireEvent.click(resetBtn);

    expect(screen.getByText(OFFICIAL_CHANNELS.CYBERCRIME_1930.name)).toBeDefined();
    expect(screen.getByText(OFFICIAL_CHANNELS.SEBI_SCORES.name)).toBeDefined();
  });

  it("keeps financial-loss guidance and 1930 helpline instructions prominent", () => {
    render(<OfficialReportingGateway showEmergencyBanner={true} />);

    expect(
      screen.getByText(/Active Financial Loss or Unauthorized Transfer\?/i)
    ).toBeDefined();

    const emergencyCallLinks = screen.getAllByRole("link", { name: /Call National Cyber Crime Helpline at 1930/i });
    expect(emergencyCallLinks.length).toBeGreaterThanOrEqual(1);
    expect(emergencyCallLinks[0]?.getAttribute("href")).toBe("tel:1930");
  });

  it("clearly distinguishes the three separate banking channels", () => {
    render(<OfficialReportingGateway defaultCategory="ALL" />);

    // 1. Bank Fraud Desk: 24x7 immediate reporting
    expect(screen.getByText(OFFICIAL_CHANNELS.BANK_FRAUD_DESK.name)).toBeDefined();
    expect(
      screen.getByText(
        new RegExp((OFFICIAL_CHANNELS.BANK_FRAUD_DESK.officialContactGuidance ?? "").slice(0, 40), "i")
      )
    ).toBeDefined();

    // 2. Bank Internal Grievance Desk: formal dispute and PNO escalation
    expect(screen.getByText(OFFICIAL_CHANNELS.BANK_INTERNAL_GRIEVANCE.name)).toBeDefined();
    expect(
      screen.getByText(
        new RegExp((OFFICIAL_CHANNELS.BANK_INTERNAL_GRIEVANCE.officialContactGuidance ?? "").slice(0, 40), "i")
      )
    ).toBeDefined();

    // 3. RBI Ombudsman: statutory escalation under RB-IOS 2026
    expect(screen.getByText(OFFICIAL_CHANNELS.RBI_OMBUDSMAN.name)).toBeDefined();
    const rbiOmbudsmanLink = screen.getByRole("link", {
      name: /Open RBI Ombudsman \(RB-IOS 2026\) official portal in a new tab/i,
    });
    expect(rbiOmbudsmanLink.getAttribute("href")).toBe("https://cms.rbi.org.in/");
  });

  it("does not render fabricated links for bank channels lacking a generic URL", () => {
    render(<OfficialReportingGateway defaultCategory="BANK_GRIEVANCE" />);

    // Bank Internal Grievance Desk has no officialUrl
    expect(OFFICIAL_CHANNELS.BANK_INTERNAL_GRIEVANCE.officialUrl).toBeUndefined();

    // Verify it renders the safe guidance box and NOT an outbound portal link
    expect(
      screen.queryByRole("link", {
        name: /Open Bank Internal Grievance Desk official portal/i,
      })
    ).toBeNull();

    expect(screen.getByText(/No Generic External URL \(Bank-Specific Action Required\):/i)).toBeDefined();
  });

  it("distinguishes SEBI SCORES 2.0 (registered) from SEBI MI Portal (unregistered)", () => {
    render(<OfficialReportingGateway defaultCategory="INVESTMENT_SECURITIES" />);

    // SCORES 2.0
    expect(screen.getByText(OFFICIAL_CHANNELS.SEBI_SCORES.name)).toBeDefined();
    expect(
      screen.getByText(/Formal investor grievance redressal against SEBI-registered entities/i)
    ).toBeDefined();

    // SEBI MI Portal
    expect(screen.getByText(OFFICIAL_CHANNELS.SEBI_MI_PORTAL.name)).toBeDefined();
    expect(
      screen.getByText(/Confidential tips regarding suspected unregistered investment advisors/i)
    ).toBeDefined();
  });

  it("verifies external links carry secure target and rel attributes with no query parameters", () => {
    render(<OfficialReportingGateway defaultCategory="ALL" />);

    const portalLinks = screen.getAllByRole("link", { name: /official portal in a new tab/i });
    expect(portalLinks.length).toBeGreaterThan(0);

    portalLinks.forEach((link) => {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.getAttribute("rel")).toContain("noreferrer");

      const href = link.getAttribute("href");
      expect(href).toBeDefined();
      expect(href).not.toContain("?");
      expect(href).not.toContain("victim");
      expect(href).not.toContain("complaint");
    });
  });

  it("renders the prominent Anti-Recovery-Scam notice", () => {
    render(<OfficialReportingGateway />);

    expect(screen.getByText(/Notice on Fake “Fund Recovery” Scams/i)).toBeDefined();
    expect(
      screen.getByText(/Scamfy cannot guarantee that defrauded funds will be frozen or recovered/i)
    ).toBeDefined();
    expect(
      screen.getByText(/Be extremely vigilant against private individuals/i)
    ).toBeDefined();
  });

  it("explicitly clarifies that opening a portal does not automatically submit a complaint", () => {
    render(<OfficialReportingGateway />);

    expect(
      screen.getByText(
        /Opening official portals or following guidance does not automatically submit a formal complaint/i
      )
    ).toBeDefined();
  });

  it("supports channel selection callback when onSelectChannel prop is passed", () => {
    const onSelect = vi.fn();
    render(<OfficialReportingGateway onSelectChannel={onSelect} defaultCategory="TELECOM" />);

    const selectBtn = screen.getByRole("button", { name: /Select Channel/i });
    fireEvent.click(selectBtn);

    expect(onSelect).toHaveBeenCalledWith(OFFICIAL_CHANNELS.CHAKSHU_DOT);
  });
});
