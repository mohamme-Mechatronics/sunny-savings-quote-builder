import { describe, expect, it } from "vitest";
import rows from "../../data/catalog/batteries-batch-3.json";

describe("Fendi plastic and Rafal Plus battery prices are supplied in SAR", () => {
  it.each([
    ["BAT_FENDI_P12_100", 650], ["BAT_FENDI_P12_150", 900], ["BAT_FENDI_P12_200", 1200],
    ["BAT_RAFAL_PLUS_16K_48", 6750], ["BAT_RAFAL_PLUS_10K_48", 5300], ["BAT_RAFAL_PLUS_8K_24", 3850],
    ["BAT_RAFAL_PLUS_5K_48", 2800], ["BAT_RAFAL_PLUS_5K_24", 2800], ["BAT_RAFAL_PLUS_2_5K_24", 1700],
  ] as const)("%s has the requested Saudi price", (key, sar) => {
    const row = rows.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(Math.round(row.price * 3.8 * 100) / 100).toBe(sar);
  });
});
