import { describe, expect, it } from "vitest";
import inverters from "../../data/catalog/inverters.json";

describe("Inverter Excel prices supplied in Saudi riyals", () => {
  it.each([
    ["INV_AXPERT_VM2_1200", 610], ["INV_AXPERT_VM2_2500", 690],
    ["INV_AXPERT_VM2_3000", 700], ["INV_RAFAL_VM2_PLUS_3000", 620],
    ["INV_RAFAL_VM3_TWIN_4K", 1030], ["INV_RAFAL_VM3_TWIN_6K", 1140],
    ["INV_AXPERT_ULTRA_8K", 2470], ["INV_AXPERT_ULTRA_11K", 2774],
    ["INV_AXPERT_VM4_4K_TWIN", 1121], ["INV_AXPERT_VM4_6K_TWIN", 1255],
    ["INV_AXPERT_VM2_1_5K", 665], ["INV_AXPERT_VM2_3K", 760],
    ["INV_AXPERT_VM2_4_2K", 950], ["INV_AXPERT_VM2_6_2K", 1120],
    ["INV_AXPERT_KING2_6K", 1150], ["INV_AXPERT_VM3_4K_27A", 1100],
    ["INV_AXPERT_VM3_6K_27A", 1273], ["INV_AXPERT_VM3_6_5K_40A", 1292],
    ["INV_AXPERT_MAX_AIR_12K", 2964], ["INV_INFINI_V4_6_6K", 2350],
    ["INV_INFINI_V4_10_6K", 3154],
  ] as const)("%s converts to exactly %s SAR at 3.8", (key, sar) => {
    const item = inverters.find((row) => row.key === key);
    if (!item) throw new Error(`Missing inverter ${key}`);
    expect(item.price * 3.8).toBeCloseTo(sar, 8);
  });
});