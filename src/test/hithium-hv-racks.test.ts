import { describe, expect, it } from "vitest";
import eve from "../../data/catalog/eve-hv-racks.json";
import hit from "../../data/catalog/hithium-hv-racks.json";
import seed from "@/data/seed-catalog.json";
import { rackCellOk } from "@/components/QuoteBuilder";

describe("HITHIUM racks copy EVE racks with only the cell type changed", () => {
  it("has one HITHIUM row per EVE row with same name and price", () => {
    expect(hit).toHaveLength(eve.length);
    eve.forEach((e, i) => {
      const h = hit[i]!;
      expect(h.key).toBe(e.key.replace("RACK_EVE_", "RACK_HITHIUM_"));
      expect(h.name).toBe(e.name);
      expect(h.price).toBe(e.price);
      expect(h.specs).toEqual(e.specs.map((s) => s.replace("الخلايا: EVE،", "الخلايا: HITHIUM،")));
    });
  });
  it("ships in the seed", () => {
    const keys = new Set((seed as { key: string }[]).map((r) => r.key));
    hit.forEach((h) => expect(keys.has(h.key)).toBe(true));
  });
  it("cell buttons split the racks section", () => {
    expect(rackCellOk("RACK_EVE_HV_6_MODULES", "EVE")).toBe(true);
    expect(rackCellOk("RACK_EVE_HV_6_MODULES", "HITHIUM")).toBe(false);
    expect(rackCellOk("RACK_HITHIUM_HV_6_MODULES", "HITHIUM")).toBe(true);
    expect(rackCellOk("RACK_HITHIUM_HV_6_MODULES", "EVE")).toBe(false);
  });
});
