import { describe, expect, it } from "vitest";
import rows from "../../data/catalog/rafal-xg-inverters.json";

describe("Rafal XG supplied dollar prices", () => {
  it.each([[6, 400], [8, 550], [10, 650], [25, 1100], [30, 1500], [110, 3500]])(
    "%s kW keeps its %s USD price without SAR conversion",
    (kw, usd) => {
      const row = rows.find((r) => r.key === `INV_RAFAL_XG_${kw}K`);
      if (!row) throw new Error(`Missing ${kw} kW inverter`);
      expect(row.price).toBe(usd);
    },
  );
});