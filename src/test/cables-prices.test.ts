import { describe, expect, it } from "vitest";
import rows from "../../data/catalog/cables.json";

describe("LEADER cable prices are supplied in SAR", () => {
  it.each([
    ["CABLE_LEADER_1X6", 6], ["CABLE_LEADER_1X10", 12], ["CABLE_LEADER_2X4", 6], ["CABLE_LEADER_2X6", 10],
    ["CABLE_LEADER_2X10", 130], ["CABLE_LEADER_1X25", 160], ["CABLE_LEADER_1X35", 190],
  ] as const)("%s has the requested Saudi price", (key, sar) => {
    const row = rows.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(Math.round(row.price * 3.8 * 100) / 100).toBe(sar);
  });
});
