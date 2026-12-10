import { beforeEach, describe, expect, it, vi } from "vitest";

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock("idb-keyval", () => ({
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown) => { store.set(k, v); },
}));

const { deleteCatalogItem, listCatalog } = await import("@/lib/local-db");
const { default: seed } = await import("@/data/seed-catalog.json");

const SAR = 3.8;
const KEY = "DC_FIRE_EXTINGUISHER_BREAKER";
const withoutItem = () => (seed as { key: string }[]).filter((r) => r.key !== KEY);

describe("catalog seed sync on an installed device", () => {
  beforeEach(() => store.clear());

  it("shows the fire extinguishing breaker at 28 SAR on a device that already has a catalog", async () => {
    store.set("rafal:catalog", withoutItem());
    const out = await listCatalog();
    const row = out.find((r) => r.key === KEY);
    expect(row?.name).toBe("قاطع اطفاء حريق");
    expect(row?.category).toBe("dc_protection");
    expect(Math.round(Number(row?.price) * SAR * 100) / 100).toBe(28);
    expect(out.some((r) => r.key === "DC_MCB_2P_32A")).toBe(true);
  });

  it("keeps the item deleted after the user removes it", async () => {
    store.set("rafal:catalog", withoutItem());
    await listCatalog();
    await deleteCatalogItem({ data: { key: KEY } });
    const out = await listCatalog();
    expect(out.some((r) => r.key === KEY)).toBe(false);
  });
});
