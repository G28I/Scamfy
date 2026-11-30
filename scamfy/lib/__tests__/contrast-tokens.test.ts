import { describe, it, expect } from "vitest";

/**
 * Calculates standard WCAG 2.2 relative luminance for a given hex color.
 * https://www.w3.org/WAI/GL/wiki/Relative_luminance
 */
function getRelativeLuminance(hex: string): number {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Calculates WCAG 2.2 contrast ratio between two hex colors.
 * (L1 + 0.05) / (L2 + 0.05) where L1 is the lighter color.
 */
function getContrastRatio(hex1: string, hex2: string): number {
  const lum1 = getRelativeLuminance(hex1);
  const lum2 = getRelativeLuminance(hex2);
  const l1 = Math.max(lum1, lum2);
  const l2 = Math.min(lum1, lum2);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Alpha composites a foreground hex over a background hex.
 */
function composite(fgHex: string, alpha: number, bgHex: string): string {
  const fg = fgHex.replace("#", "");
  const bg = bgHex.replace("#", "");
  const fgR = parseInt(fg.substring(0, 2), 16);
  const fgG = parseInt(fg.substring(2, 4), 16);
  const fgB = parseInt(fg.substring(4, 6), 16);
  const bgR = parseInt(bg.substring(0, 2), 16);
  const bgG = parseInt(bg.substring(2, 4), 16);
  const bgB = parseInt(bg.substring(4, 6), 16);

  const r = Math.round(fgR * alpha + bgR * (1 - alpha));
  const g = Math.round(fgG * alpha + bgG * (1 - alpha));
  const b = Math.round(fgB * alpha + bgB * (1 - alpha));

  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

describe("WCAG 2.2 AA Contrast Compliance", () => {
  describe("Core Tokens & Surface Combinations", () => {
    it("satisfies >= 4.5:1 for muted text on light background", () => {
      const cr = getContrastRatio("#64748b", "#f8fafc");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for muted text on dark background", () => {
      const cr = getContrastRatio("#94a3b8", "#080c14");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for destructive input error text in dark mode", () => {
      // --destructive (#ef4444) on dark surface (#080c14)
      const cr = getContrastRatio("#ef4444", "#080c14");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for solid destructive button/badge text in dark mode", () => {
      // #ffffff on dark:bg-red-600 (#dc2626)
      const cr = getContrastRatio("#ffffff", "#dc2626");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for emergency button text in dark mode", () => {
      // #ffffff (--risk-critical-text) on #dc2626 (--risk-critical-border)
      const cr = getContrastRatio("#ffffff", "#dc2626");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe("Alert Component Semantic Variants", () => {
    it("satisfies >= 4.5:1 for emergency alert text in dark mode", () => {
      // #ffffff (--risk-critical-text) on #450a0a (--risk-critical-bg)
      const cr = getContrastRatio("#ffffff", "#450a0a");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for calibrated destructive alert in light mode", () => {
      // text-red-900 (#7f1d1d) on bg-red-50 (#fef2f2)
      const cr = getContrastRatio("#7f1d1d", "#fef2f2");
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });

    it("satisfies >= 4.5:1 for calibrated destructive alert in dark mode", () => {
      // dark:text-red-200 (#fecaca) on composited dark:bg-red-950/40 (#450a0a at 40% over #080c14)
      const bg = composite("#450a0a", 0.4, "#080c14");
      const cr = getContrastRatio("#fecaca", bg);
      expect(cr).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe("Cases Page Emergency Helpline Banner", () => {
    const darkSurface = composite("#450a0a", 0.8, "#080c14"); // red-950/80 on dark bg
    const lightSurface = composite("#fef2f2", 1.0, "#ffffff"); // red-50

    it("satisfies >= 4.5:1 for heading in dark mode", () => {
      // dark:text-white (#ffffff)
      const cr = getContrastRatio("#ffffff", darkSurface);
      expect(cr).toBeGreaterThanOrEqual(4.5);
      expect(cr).toBeGreaterThan(14.0);
    });

    it("satisfies >= 4.5:1 for body copy in dark mode", () => {
      // dark:text-red-100 (#fee2e2)
      const cr = getContrastRatio("#fee2e2", darkSurface);
      expect(cr).toBeGreaterThanOrEqual(4.5);
      expect(cr).toBeGreaterThan(10.0);
    });

    it("satisfies >= 4.5:1 for heading in light mode", () => {
      // text-red-950 (#450a0a) on lightSurface (#fef2f2)
      const cr = getContrastRatio("#450a0a", lightSurface);
      expect(cr).toBeGreaterThanOrEqual(4.5);
      expect(cr).toBeGreaterThan(14.0);
    });

    it("satisfies >= 4.5:1 for body copy in light mode", () => {
      // text-red-950 (#450a0a) on lightSurface (#fef2f2)
      const cr = getContrastRatio("#450a0a", lightSurface);
      expect(cr).toBeGreaterThanOrEqual(4.5);
      expect(cr).toBeGreaterThan(14.0);
    });
  });
});
