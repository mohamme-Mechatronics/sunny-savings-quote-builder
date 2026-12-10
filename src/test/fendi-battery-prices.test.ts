import { describe, expect, it } from "vitest";
import batteries from "../../data/catalog/fendi-batteries.json";

describe("Fendi battery prices are supplied in SAR", () => {
  it.each([
    ["BAT_FENDI_FE12_100", 680],
    ["BAT_FENDI_FE12_150", 980],
    ["BAT_FENDI_FE12_200", 1250],
    ["BAT_FENDI_FE12_314", 1450],
  ] as const)("%s has the requested Saudi price", (key, sar) => {
    const battery = batteries.find((row) => row.key === key);
    if (!battery) throw new Error(`Missing catalog battery ${key}`);
    expect(Math.round(battery.price * 3.8 * 100) / 100).toBe(sar);
  });
});