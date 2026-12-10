import { describe, expect, it } from "vitest";
import rows from "../../data/catalog/pumps.json";

describe("Fendi pump prices are supplied in SAR", () => {
  it.each([
    ["PUMP_FENDI_ACDC_1100", 600], ["PUMP_FENDI_ACDC_1500", 670], ["PUMP_FENDI_ACDC_2200", 870],
    ["PUMP_FENDI_DC_300", 370], ["PUMP_FENDI_DC_400", 390], ["PUMP_FENDI_DC_600", 410],
    ["PUMP_FENDI_DC_750", 430], ["PUMP_FENDI_DC_1100", 500], ["PUMP_FENDI_DC_1500", 550],
  ] as const)("%s has the requested Saudi price", (key, sar) => {
    const row = rows.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(Math.round(row.price * 3.8 * 100) / 100).toBe(sar);
  });
});
