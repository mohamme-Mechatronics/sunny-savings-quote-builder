import { beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/data/seed-catalog.json";
import { updateCatalogSpecs } from "@/lib/catalog-spec-updates";

type Row = { key: string; name: string; category: string; specs: string[]; price: number | null };
const rows = seed as Row[];
const sources = Object.values(import.meta.glob<{ default: Row[] }>("../../data/catalog/*.json", { eager: true })).flatMap((m) => m.default);
const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => { store.set(key, value); },
}));
const { listCatalog } = await import("@/lib/local-db");

describe.each([["seed", rows], ["source catalogs", sources]] as const)("specification rules in %s", (_label, catalog) => {
  it.each([
    ["INV_DEYE_50K_HV3_1IN", 8], ["INV_DEYE_50K_HV3_2IN", 8],
    ["INV_DEYE_80K_HV3", 12], ["INV_DEYE_100K_HV3", 20], ["INV_DEYE_125K_HV3", 20],
  ] as const)("%s has %i strings", (key, count) => {
    const found = catalog.filter((r) => r.key === key);
    expect(found.length).toBeGreaterThan(0);
    for (const r of found) expect(r.specs).toContain(`عدد الـstrings: ${count}`);
  });
  it("314Ah batteries have 8000 cycles while 100Ah stays at 6000", () => {
    const batteries = catalog.filter((r) => r.category === "batteries" && r.specs.some((s) => /سعة البطارية\s*:\s*314\s*أمبير/.test(s)));
    expect(batteries.length).toBeGreaterThan(0);
    for (const r of batteries) expect(r.specs.filter((s) => /^عدد الدورات\s*:/.test(s))).toEqual(["عدد الدورات: 8000 دورة"]);
    expect(catalog.find((r) => r.key === "BAT_FENDI_FE12_100")?.specs).toContain("عدد الدورات: 6000 دورة");
  });
  it("has no battery weights", () => {
    const batteries = catalog.filter((r) => r.category === "batteries");
    expect(batteries.length).toBeGreaterThan(0);
    expect(batteries.flatMap((r) => r.specs).filter((s) => /الوزن/.test(s))).toEqual([]);
  });
  it("existing Bluetooth features include Wi-Fi", () => {
    const features = catalog.filter((r) => r.category === "batteries").flatMap((r) => r.specs).filter((s) => /بلوتوث|Bluetooth/i.test(s));
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) expect(feature).toContain("واي فاي");
  });
  it("removes accessory warranties but retains battery rack warranty", () => {
    const accessories = catalog.filter((r) => /^RACK_(EVE|HITHIUM)_HV_(METAL_BASE|CONTROL_BOX_BRACKET)$/.test(r.key));
    expect(accessories).toHaveLength(4);
    expect(accessories.flatMap((r) => r.specs).filter((s) => /ضمان/.test(s))).toEqual([]);
    expect(catalog.find((r) => r.key === "RACK_EVE_HV_51V_314AH")?.specs).toContain("الضمان: 5 سنوات");
  });
  it("removes packaging from every section", () => {
    expect(catalog.flatMap((r) => r.specs).filter((s) => /التعبئة/.test(s))).toEqual([]);
  });
  it("removes cable origins and marks LEADER copper cables", () => {
    const cables = catalog.filter((r) => r.key.startsWith("CABLE_LEADER_"));
    expect(cables).toHaveLength(7);
    for (const cable of cables) {
      expect(cable.name).toContain("LEADER نحاس مجلفن");
      expect(cable.specs.filter((s) => /منشأ|منشاء/.test(s))).toEqual([]);
    }
  });
  it("removes battery-only inverter output", () => {
    expect(catalog.filter((r) => r.category === "inverters").flatMap((r) => r.specs).filter((s) => /قدرة الخرج بالبطارية فقط/.test(s))).toEqual([]);
  });
});

describe("installed catalog corrections", () => {
  beforeEach(() => store.clear());
  it("corrects old specifications without changing the device price or unrelated edits", async () => {
    const existing = rows.map((r) => ({ ...r, specs: [...r.specs] }));
    const inverter = existing.find((r) => r.key === "INV_DEYE_80K_HV3");
    const battery = existing.find((r) => r.key === "BAT_RAFAL_314");
    const cable = existing.find((r) => r.key === "CABLE_LEADER_1X6");
    const base = existing.find((r) => r.key === "RACK_EVE_HV_METAL_BASE");
    if (!inverter || !battery || !cable || !base) throw new Error("Missing fixtures");
    inverter.price = 5432;
    inverter.specs = ["عدد MPPT: 6", "عدد السلاسل: 6", "ملاحظة خاصة محفوظة"];
    battery.specs = ["سعة البطارية: 314 أمبير ساعة", "عدد الدورات: 6000 دورة", "الوزن: 35 كيلو", "الوظائف الإضافية: Bluetooth"];
    cable.name = "كابل طاقة شمسية LEADER مفرد 1×6 مم";
    cable.specs.push("المنشأ: الصين", "التعبئة: لفة 100 متر");
    base.specs.push("الضمان: 5 سنوات");
    store.set("rafal:catalog", existing);
    const result = await listCatalog();
    const inv = result.find((r) => r.key === inverter.key);
    expect(inv?.price).toBe(5432);
    expect(inv?.specs).toEqual(["عدد المنظمات: MPPT 6", "عدد الـstrings: 12", "ملاحظة خاصة محفوظة"]);
    expect(result.find((r) => r.key === battery.key)?.specs).toEqual(["سعة البطارية: 314 أمبير ساعة", "عدد الدورات: 8000 دورة", "الوظائف الإضافية: بلوتوث _ واي فاي", "الضمان: 3 سنوات"]);
    expect(result.find((r) => r.key === cable.key)?.name).toContain("LEADER نحاس مجلفن");
    expect(result.find((r) => r.key === base.key)?.specs).not.toContain("الضمان: 5 سنوات");
    expect(await listCatalog()).toEqual(result);
  });
  it("keeps normalization idempotent for every shipped row", () => {
    for (const row of rows) expect(updateCatalogSpecs(row)).toBe(row);
  });
});