import { describe, expect, it } from "vitest";
import { TABLES } from "@/components/QuoteBuilder";
import rows from "../../data/catalog/pumps.json";

const tab = TABLES.find((t) => t.k === "pumps");

describe("pumps section in the quote list", () => {
  it("offers the pumps tab in the quote builder", () => {
    expect(tab?.t).toBe("الغطاسات");
  });
  it("uses the same category key as the stored pump items", () => {
    expect([...new Set(rows.map((r) => r.category))]).toEqual([tab?.k]);
  });
  it("sits before the free-item tab so every product section stays listed", () => {
    expect(TABLES.findIndex((t) => t.k === "pumps")).toBeLessThan(TABLES.findIndex((t) => t.k === "custom"));
  });
});
