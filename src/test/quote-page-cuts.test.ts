import { describe, expect, it } from "vitest";
import { findQuotePageCut } from "@/lib/quote-page-cuts";

describe("quote page cuts", () => {
  it("moves an entire line when the page limit intersects its text", () => {
    const ink = (row: number) => row >= 90 && row <= 110;
    expect(findQuotePageCut(0, 100, (row) => !ink(row))).toBe(87);
  });
  it("never substitutes an unverified spec boundary for a clean pixel band", () => {
    const blank = (row: number) => row >= 70 && row <= 78;
    const cut = findQuotePageCut(0, 100, blank);
    expect(cut).toBe(76);
    expect([cut - 2, cut - 1, cut, cut + 1, cut + 2].every(blank)).toBe(true);
  });
  it("searches earlier than half a page when a tall block occupies the remainder", () => {
    expect(findQuotePageCut(0, 1000, (row) => row >= 200 && row <= 210)).toBe(208);
  });
  it("refuses a cut when no whitespace exists instead of slicing through text", () => {
    expect(() => findQuotePageCut(0, 100, () => false)).toThrow();
  });
});