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
  it("every Deye model follows the 20kW field order, with extras last", () => {
    const order = [
      "موديل", "قدرة تحمل الإنفرتر دخل من الألواح", "الحد الأقصى لجهد الدائرة المفتوحة",
      "عدد المنظمات", "الحد الأعلى لتيار الألواح لكل MPPT", "مدى الفلتية لكل MPPT",
      "توافق البطاريات", "فلتية البطاريات", "الحد الأقصى لتيار الشحن", "عدد مدخل البطاريات",
      "الكفاءة", "فلتية الخرج", "نطاق درجة حرارة التشغيل", "نظام حماية ضد الماء",
    ];
    const deye = catalog.filter((row) => row.key.startsWith("INV_DEYE_"));
    expect(deye.length).toBeGreaterThan(0);
    for (const row of deye) {
      const ranks = row.specs.map((s) => {
        const rank = order.findIndex((label) => s.startsWith(label));
        return rank < 0 ? order.length : rank;
      });
      expect(ranks, row.key).toEqual([...ranks].sort((a, b) => a - b));
    }
  });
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
  it("the assembled DC one-group box lists its parts", () => {
    const box = catalog.find((r) => r.key === "BOX_DC_1G");
    if (!box) throw new Error("Missing BOX_DC_1G");
    for (const part of [
      "المحتويات: صندوق بلاستيك ووتر بروف 8 خطوط",
      "المحتويات: حافظة فيوز DC عدد 2",
      "المحتويات: فيوز DC 32 أمبير عدد 2",
      "المحتويات: قاطع MCB خطين 32 أمبير",
    ]) expect(box.specs, part).toContain(part);
  });
});

describe("installed catalog corrections", () => {
  beforeEach(() => store.clear());
  it("reorders an installed Deye catalog without losing any specifications or price", async () => {
    const row = rows.find((r) => r.key === "INV_DEYE_80K_HV3");
    if (!row) throw new Error("Missing Deye fixture");
    const old = { ...row, specs: [...row.specs].reverse(), price: 5432 };
    store.set("rafal:catalog", [old]);
    const updated = (await listCatalog()).find((r) => r.key === row.key);
    expect(updated?.price).toBe(5432);
    expect([...(updated?.specs as string[])].sort()).toEqual([...row.specs].sort());
    const spec = updated?.specs as string[];
    expect(spec.slice(0, 5)).toEqual([
      "موديل: SUN-80K-SG02HP3-EU-EM6",
      "قدرة تحمل الإنفرتر دخل من الألواح: 160000 (Wp)",
      "الحد الأقصى لجهد الدائرة المفتوحة: 1000",
      "عدد المنظمات: MPPT 6 (سلسلتان لكل MPPT)",
      "الحد الأعلى لتيار الألواح لكل MPPT: 36 × 6 أمبير",
    ]);
    expect(spec.indexOf("نطاق درجة حرارة التشغيل: -40 إلى +60 درجة مئوية")).toBeLessThan(spec.indexOf("نظام حماية ضد الماء IP65"));
    expect(await listCatalog()).toEqual(await listCatalog());
  });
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
  it("adds the assembled box parts to an installed catalog and keeps the device price", async () => {
    const existing = rows.map((r) => ({ ...r, specs: [...r.specs] }));
    const box = existing.find((r) => r.key === "BOX_DC_1G");
    if (!box) throw new Error("Missing BOX_DC_1G fixture");
    box.specs = ["التيار: DC", "عدد المجموعات: 1"];
    box.price = 99;
    store.set("rafal:catalog", existing);
    const result = await listCatalog();
    const updated = result.find((r) => r.key === box.key);
    expect(updated?.price).toBe(99);
    expect(updated?.specs).toEqual([
      "التيار: DC",
      "عدد المجموعات: 1",
      "المحتويات: صندوق بلاستيك ووتر بروف 8 خطوط",
      "المحتويات: حافظة فيوز DC عدد 2",
      "المحتويات: فيوز DC 32 أمبير عدد 2",
      "المحتويات: قاطع MCB خطين 32 أمبير",
    ]);
    expect(await listCatalog()).toEqual(result);
  });
  it("keeps normalization idempotent for every shipped row", () => {
    for (const row of rows) expect(updateCatalogSpecs(row)).toBe(row);
  });
});