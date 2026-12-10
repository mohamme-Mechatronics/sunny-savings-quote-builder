import { beforeEach, describe, expect, it, vi } from "vitest";
import rows from "../../data/catalog/eve-hv-racks.json";
import seed from "@/data/seed-catalog.json";
import { sectionsOf } from "@/lib/catalog-sections";

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => { store.set(key, value); },
}));
const { listCatalog } = await import("@/lib/local-db");

const EN = "Rack-mounted high-voltage Energy storage battery";
const NAMED = [
  "RACK_EVE_HV_51V_314AH",
  "RACK_EVE_HV_6_MODULES",
  "RACK_EVE_HV_8_MODULES",
  "RACK_EVE_HV_9_MODULES",
  "RACK_EVE_HV_10_MODULES",
  "RACK_EVE_HV_13_MODULES",
  "RACK_EVE_HV_14_MODULES",
  "RACK_EVE_HV_15_MODULES",
];
const MODULE_COUNTS = [6, 8, 9, 10, 13, 14, 15] as const;
const nameOf = (key: string) => {
  const row = rows.find((r) => r.key === key);
  if (!row) throw new Error(`Missing catalog row ${key}`);
  return row.name;
};

describe("EVE rack prices supplied in USD", () => {
  it.each([
    ["RACK_EVE_HV_51V_314AH", 2200],
    ["RACK_EVE_HV_6_MODULES", 13200],
    ["RACK_EVE_HV_8_MODULES", 17600],
    ["RACK_EVE_HV_9_MODULES", 19800],
    ["RACK_EVE_HV_10_MODULES", 22000],
    ["RACK_EVE_HV_13_MODULES", 28600],
    ["RACK_EVE_HV_14_MODULES", 30800],
    ["RACK_EVE_HV_15_MODULES", 33000],
    ["RACK_EVE_HV_CONTROL_BOX_BRACKET", 1400],
    ["RACK_EVE_HV_METAL_BASE", 100],
  ])("%s has the requested dollar price %s, excluding separate accessories", (key, price) => {
    const row = rows.find((r) => r.key === key);
    expect(row?.price).toBe(price);
    expect(seed.find((r) => r.key === key)?.price).toBe(price);
  });

  it.each(rows.filter((r) => r.key.includes("MODULES") || r.key.includes("314AH")))
    ("$key uses EVE cells rather than Greatpower", (row) => {
      expect(row.specs.some((s) => s.includes("EVE"))).toBe(true);
      expect(row.specs.join(" ")).not.toMatch(/greatpower/i);
      expect(seed.find((r) => r.key === row.key)?.specs).toEqual(row.specs);
    });

  it("the separate metal base supports five layers", () => {
    expect(rows.find((r) => r.key === "RACK_EVE_HV_METAL_BASE")?.specs).toContain("سعة القاعدة: حتى 5 طبقات");
  });
});

describe("rack names carry the RAFAL brand", () => {
  it.each(NAMED)("%s is named as a RAFAL high-voltage energy storage battery", (key) => {
    const name = nameOf(key);
    expect(name).toContain("رافال عالية الجهد");
    expect(name).toContain(EN);
    expect(name).not.toContain("EVE");
    expect(seed.find((r) => r.key === key)?.name).toBe(name);
  });

  it.each(MODULE_COUNTS)("%i-battery rack uses the requested bilingual name", (count) => {
    const key = `RACK_EVE_HV_${count}_MODULES`;
    const expected = `راك بطاريات رافال عالية الجهد (${count}بطاريات) ${count} ${EN}`;
    expect(nameOf(key)).toBe(expected);
    expect(seed.find((r) => r.key === key)?.name).toBe(expected);
  });

  it("no rack row is still named after EVE", () => {
    expect(rows.filter((r) => /EVE/i.test(r.name)).map((r) => r.key)).toEqual([]);
  });
});

describe("a device that saved the old rack names", () => {
  beforeEach(() => store.clear());

  it("shows the RAFAL name and keeps the supplied price", async () => {
    const old = "بطارية راك EVE عالية الجهد 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة";
    store.set("rafal:catalog", seed.map((r) => (r.key === "RACK_EVE_HV_51V_314AH" ? { ...r, name: old } : r)));
    const out = await listCatalog();
    const row = out.find((r) => r.key === "RACK_EVE_HV_51V_314AH");
    expect(row?.name).toBe(nameOf("RACK_EVE_HV_51V_314AH"));
    expect(row?.price).toBe(2200);
  });

  it.each(MODULE_COUNTS)("updates the previous RAFAL group name for %i batteries", async (count) => {
    const key = `RACK_EVE_HV_${count}_MODULES`;
    const energy = { 6: "96.46", 8: "128.61", 9: "144.7", 10: "160.77", 13: "209", 14: "225", 15: "241" }[count];
    const old = `مجموعة راكات رافال عالية الجهد ${EN} ${count} بطاريات — ${energy} كيلوواط ساعة`;
    store.set("rafal:catalog", seed.map((r) => (r.key === key ? { ...r, name: old } : r)));
    const out = await listCatalog();
    expect(out.find((r) => r.key === key)?.name).toBe(nameOf(key));
  });

  it("keeps a rack name the user typed by hand", async () => {
    store.set("rafal:catalog", seed.map((r) => (r.key === "RACK_EVE_HV_6_MODULES" ? { ...r, name: "اسمي الخاص" } : r)));
    const out = await listCatalog();
    expect(out.find((r) => r.key === "RACK_EVE_HV_6_MODULES")?.name).toBe("اسمي الخاص");
  });
});

describe("racks reach an already-installed device", () => {
  beforeEach(() => store.clear());
  it.each(["EVE", "HITHIUM"])("removes the obsolete group components spec from stored %s racks without changing other data", async (cell) => {
    const key = `RACK_${cell}_HV_6_MODULES`;
    const oldGroupSpec = "مكونات المجموعة: البطاريات فقط؛ صندوق التحكم والقواعد المعدنية أصناف منفصلة";
    const original = seed.find((r) => r.key === key);
    if (!original) throw new Error("Rack seed required");
    const customSpecs = [...original.specs, "ملاحظة خاصة", oldGroupSpec];
    store.set("rafal:catalog", seed.map((r) => r.key === key ? { ...r, name: "اسمي الخاص", price: 123, specs: customSpecs } : r));
    const out = await listCatalog();
    const row = out.find((r) => r.key === key);
    expect(row?.specs).toEqual([...original.specs, "ملاحظة خاصة"]);
    expect(row?.name).toBe("اسمي الخاص");
    expect(row?.price).toBe(123);
    expect((await listCatalog()).find((r) => r.key === key)?.specs).toEqual(row?.specs);
  });
  it("adds all ten rows in storage without overwriting an existing price", async () => {
    const old = seed.filter((r) => !r.key.startsWith("RACK_EVE_HV_"));
    const first = old[0];
    if (!first) throw new Error("Existing catalog required");
    store.set("rafal:catalog", old.map((r) => (r.key === first.key ? { ...r, price: 123 } : r)));
    const catalog = await listCatalog();
    expect(catalog.find((r) => r.key === first.key)?.price).toBe(123);
    for (const row of rows) {
      expect(catalog.filter((r) => r.key === row.key)).toHaveLength(1);
      expect(sectionsOf(row.key, row.category)).toEqual(["racks"]);
      if (NAMED.includes(row.key)) expect(catalog.find((r) => r.key === row.key)?.name).toBe(row.name);
    }
  });
});

import seedNames from "@/data/seed-catalog.json";
describe("names without model codes or capacity", () => {
  const n = (k: string) => (seedNames as { key: string; name: string }[]).find((r) => r.key === k)?.name;
  it("single HV battery has no voltage/capacity suffix", () => {
    expect(n("RACK_EVE_HV_51V_314AH")).toBe("بطارية رافال عالية الجهد Rack-mounted high-voltage Energy storage battery");
  });
  it("inverter names drop the trailing model code", () => {
    expect(n("INV_AXPERT_VM2_1200")).toBe("محولات رافال 1200 وات Axpert VM II");
    expect(n("INV_AXPERT_KING2_6K")).toBe("محولات رافال 6000 كنج توين الجيل الثاني Axpert KING II");
  });
});
