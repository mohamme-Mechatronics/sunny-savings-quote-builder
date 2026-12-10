import { describe, expect, it } from "vitest";
import seed from "@/data/seed-catalog.json";

const rows = seed as { key: string; name: string; category: string; specs: string[]; price: number }[];
const last = (k: string) => rows.find((r) => r.key === k)!.specs.find((x) => x.startsWith("الضمان"));

describe("warranty policy", () => {
  it("panels 25 years", () => expect(last("PV_SDL_585")).toBe("الضمان: 25 سنة"));
  it("racks 5 years", () => expect(last(rows.find((r) => r.key.startsWith("RACK_"))!.key)).toBe("الضمان: 5 سنوات"));
  it("Fendi, iron and 12V batteries 3 years", () => {
    expect(last("BAT_FENDI_FE12_100")).toBe("الضمان: 3 سنوات");
    expect(last("BAT_RAFAL_100")).toBe("الضمان: 3 سنوات");
    expect(last("BAT_RAFAL_FE24_100")).toBe("الضمان: 3 سنوات");
  });
  it("Deye inverters in USD", () => {
    expect(rows.find((r) => r.key === "INV_DEYE_50K_HV3")).toBeUndefined();
    expect(rows.find((r) => r.key === "INV_DEYE_50K_HV3_1IN")!.price).toBe(3600);
    expect(rows.find((r) => r.key === "INV_DEYE_50K_HV3_2IN")!.price).toBe(3800);
    expect(rows.find((r) => r.key === "INV_DEYE_80K_HV3")!.price).toBe(5500);
    expect(rows.find((r) => r.key === "INV_DEYE_100K_HV3")!.price).toBe(7000);
    expect(rows.find((r) => r.key === "INV_DEYE_125K_HV3")!.price).toBe(7800);
    expect(rows.find((r) => r.key === "INV_DEYE_16K_LV1")!.price).toBe(2050);
  });
});
