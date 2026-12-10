// All app data lives on this device (IndexedDB). No server, no internet needed.
// Functions keep the old `({ data })` call shape so screens did not need rewriting.
import { get, set } from "idb-keyval";
import seed from "@/data/seed-catalog.json";
import type { AutoRule } from "@/lib/auto-rules";

export type CatalogRow = {
  key: string; kind: string; category: string; category_title: string | null; name: string;
  unit: string | null; price: number | null; label: string | null; pdf_url: string | null;
  specs: unknown; active: boolean; sort: number; updated_at: string; auto_rules: unknown;
};
export type Customer = { id: string; phone: string; name: string | null; city: string | null; last_message: string | null; last_at: string; created_at: string };
export type QuoteItem = { key: string; name: string; unit: string | null; price: number; qty: number; specs: string[] };
export type Quote = { id: string; quote_no: string; customer_id: string | null; customer_name: string | null; phone: string | null; city: string | null; notes: string | null; items: QuoteItem[]; total: number; created_at: string; updated_at?: string };

const K = { cat: "rafal:catalog", cu: "rafal:customers", q: "rafal:quotes", kwh: "rafal:kwh", del: "rafal:catalog-deleted" };
const now = () => new Date().toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const seedRows = () => seed as unknown as CatalogRow[];

// Products renamed after a device had already saved the catalog. The stored row is
// rewritten only while it still carries the old name, so a name typed by the user
// by hand is never overwritten.
const EN = "Rack-mounted high-voltage Energy storage battery";
const RACK_GROUPS = [
  [6, "96.46"], [8, "128.61"], [9, "144.7"], [10, "160.77"],
  [13, "209"], [14, "225"], [15, "241"],
] as const;
const RENAMES: { key: string; from: string[]; to: string }[] = [
  {
    key: "RACK_EVE_HV_51V_314AH",
    from: ["بطارية راك EVE عالية الجهد 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة"],
    to: `بطارية رافال عالية الجهد ${EN}`,
  },
  {
    key: "RACK_EVE_HV_51V_314AH",
    from: [`بطارية رافال عالية الجهد ${EN} 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة`],
    to: `بطارية رافال عالية الجهد ${EN}`,
  },
  // Inverter names drop the trailing model code (e.g. "1200-12"); the owner does not want it shown.
  ...([
    ["INV_AXPERT_VM2_1200", "محولات رافال 1200 وات Axpert VM II", " 1200-12"],
    ["INV_AXPERT_VM2_2500", "محولات رافال 2500 وات Axpert VM II", " 2500-24"],
    ["INV_AXPERT_VM2_3000", "محولات رافال 3000 وات الجيل الثاني Axpert VM II", " 3000-24"],
    ["INV_AXPERT_KING2_6K", "محولات رافال 6000 كنج توين الجيل الثاني Axpert KING II", "-6000-48"],
  ] as const).map(([key, to, code]) => ({ key, from: [to + code], to })),
  ...RACK_GROUPS.map(([count, energy]) => ({
    key: `RACK_EVE_HV_${count}_MODULES`,
    from: [
      `مجموعة راكات EVE عالية الجهد ${count} بطاريات — ${energy} كيلوواط ساعة`,
      `مجموعة راكات رافال عالية الجهد ${EN} ${count} بطاريات — ${energy} كيلوواط ساعة`,
    ],
    to: `راك بطاريات رافال عالية الجهد (${count}بطاريات) ${count} ${EN}`,
  })),
];

const WARRANTY_RE = /^\s*(الضمان|ضمان)/;
const seedWarranty = new Map(
  seedRows().flatMap((r) => {
    const w = Array.isArray(r.specs) ? (r.specs as unknown[]).find((x) => typeof x === "string" && WARRANTY_RE.test(x)) : undefined;
    return typeof w === "string" ? [[r.key, w] as const] : [];
  }),
);
// Keep each item's warranty line equal to the seed's (battery/panel warranty policy).
const applyWarranty = (r: CatalogRow): CatalogRow => {
  const w = seedWarranty.get(r.key);
  if (!w || !Array.isArray(r.specs)) return r;
  const specs = r.specs as unknown[];
  const hits = specs.filter((x) => typeof x === "string" && WARRANTY_RE.test(x));
  if (hits.length === 1 && hits[0] === w) return r;
  if (!hits.length) return { ...r, specs: [...specs, w], updated_at: now() };
  const first = specs.indexOf(hits[0]);
  const next = specs.flatMap((x, i) => (i === first ? [w] : hits.includes(x) ? [] : [x]));
  return { ...r, specs: next, updated_at: now() };
};

const applyRenames = (rows: CatalogRow[]) =>
  rows.map(applyWarranty).map((r) => {
    const fix = RENAMES.find((x) => x.key === r.key && x.from.includes(r.name));
    const oldGroupSpec = "مكونات المجموعة: البطاريات فقط؛ صندوق التحكم والقواعد المعدنية أصناف منفصلة";
    const removeGroupSpec = /^RACK_(EVE|HITHIUM)_HV_\d+_MODULES$/.test(r.key)
      && Array.isArray(r.specs) && r.specs.includes(oldGroupSpec);
    if (!fix && !removeGroupSpec) return r;
    return {
      ...r,
      ...(fix ? { name: fix.to } : {}),
      ...(removeGroupSpec && Array.isArray(r.specs) ? { specs: r.specs.filter((s: unknown) => s !== oldGroupSpec) } : {}),
      updated_at: now(),
    };
  });

// Devices that already hold a catalog get any catalog item added to the seed later,
// unless the user deleted it (deleted keys are remembered and never re-added).
async function catalog(): Promise<CatalogRow[]> {
  const v = await get<CatalogRow[]>(K.cat);
  if (!v) {
    const rows = seedRows();
    await set(K.cat, rows);
    return rows;
  }
  const deleted = new Set((await get<string[]>(K.del)) ?? []);
  const have = new Set(v.map((r) => r.key));
  const missing = seedRows().filter((r) => !have.has(r.key) && !deleted.has(r.key));
  const renamed = applyRenames(v);
  const changed = renamed.some((r, i) => r !== v[i]);
  if (!missing.length && !changed) return v;
  const next = [...renamed, ...missing];
  await set(K.cat, next);
  return next;
}
const putCat = (rows: CatalogRow[]) => set(K.cat, rows);
const customers = async () => (await get<Customer[]>(K.cu)) ?? [];
const quotes = async () => (await get<Quote[]>(K.q)) ?? [];

type A<T = object> = { data: T & { pw?: string } };

export const listCatalog = async (_?: A) => [...(await catalog())].sort((a, b) => a.sort - b.sort);

export const listCustomers = async (_?: A) => [...(await customers())].sort((a, b) => b.last_at.localeCompare(a.last_at));

async function upsertCustomer(phone: string, name?: string | null, city?: string | null, last_message?: string) {
  const all = await customers();
  const ex = all.find((c) => c.phone === phone);
  if (ex) {
    if (name) ex.name = name;
    if (city) ex.city = city;
    ex.last_at = now();
    await set(K.cu, all);
    return ex.id;
  }
  const c: Customer = { id: uid(), phone, name: name || null, city: city || null, last_message: last_message ?? null, last_at: now(), created_at: now() };
  await set(K.cu, [c, ...all]);
  return c.id;
}

export const ensureCustomerByPhone = async ({ data }: A<{ phone: string; name?: string | undefined; city?: string | undefined }>) => ({ id: await upsertCustomer(data.phone, data.name, data.city) });

export const sendAttachment = async (_: A<{ id: string; text: string; file_name: string; mime: string; b64: string }>): Promise<{ ok: true }> => {
  throw new Error("الإرسال المباشر غير متاح — استخدم زر واتساب");
};

export const saveCatalogItem = async ({ data }: A<{ key: string; name: string; price: number | null; unit: string | null; pdf_url: string | null; active: boolean; specs?: string[] }>) => {
  const rows = await catalog();
  const r = rows.find((x) => x.key === data.key);
  if (!r) throw new Error("الصنف غير موجود");
  Object.assign(r, { name: data.name, price: data.price, unit: data.unit, pdf_url: data.pdf_url || null, active: data.active, updated_at: now() }, data.specs ? { specs: data.specs } : {});
  await putCat(rows);
  return { ok: true };
};

export const createCatalogItem = async ({ data }: A<{ name: string; price: number; unit: string | null; category: string; category_title: string | null; specs: string[] }>) => {
  const rows = await catalog();
  const key = "ITEM_" + Date.now().toString(36).toUpperCase();
  const sort = rows.reduce((m, r) => Math.max(m, r.sort), 0) + 1;
  rows.push({ key, kind: "item", category: data.category, category_title: data.category_title, name: data.name, unit: data.unit, price: data.price, label: null, pdf_url: null, specs: data.specs, active: true, sort, updated_at: now(), auto_rules: [] });
  await putCat(rows);
  return { key };
};

export const deleteCatalogItem = async ({ data }: A<{ key: string }>) => {
  await putCat((await catalog()).filter((r) => r.key !== data.key));
  const deleted = (await get<string[]>(K.del)) ?? [];
  if (!deleted.includes(data.key)) await set(K.del, [...deleted, data.key]);
  return { ok: true };
};

export const saveAutoRules = async ({ data }: A<{ key: string; rules: AutoRule[] }>) => {
  const rows = await catalog();
  const r = rows.find((x) => x.key === data.key);
  if (r) { r.auto_rules = data.rules; r.updated_at = now(); await putCat(rows); }
  return { ok: true };
};

export const saveQuote = async ({ data }: A<{ id?: string | null; customer_id: string | null; customer_name: string | null; phone: string | null; city: string | null; notes: string | null; items: QuoteItem[] }>) => {
  let customer_id = data.customer_id;
  const name = data.customer_name?.trim() || null;
  if (!customer_id && (name || data.phone?.trim())) customer_id = await upsertCustomer(data.phone?.trim() || `q-${Date.now()}`, name, data.city, "عرض سعر");
  const all = await quotes();
  const ex = data.id ? all.find((x) => x.id === data.id) : undefined;
  if (ex) {
    Object.assign(ex, { customer_id, customer_name: data.customer_name, phone: data.phone, city: data.city, notes: data.notes, items: data.items, total: data.items.reduce((s, i) => s + i.price * i.qty, 0), updated_at: now() });
    await set(K.q, [ex, ...all.filter((x) => x !== ex)]);
    return { id: ex.id, quote_no: ex.quote_no };
  }
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  const quote_no = `RAFAL-Q-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const q: Quote = { id: uid(), quote_no, customer_id, customer_name: data.customer_name, phone: data.phone, city: data.city, notes: data.notes, items: data.items, total: data.items.reduce((s, i) => s + i.price * i.qty, 0), created_at: now() };
  await set(K.q, [q, ...all].slice(0, 500));
  return { id: q.id, quote_no };
};

export const listQuotes = async (_?: A) => (await quotes()).slice(0, 500);

export const deleteQuote = async ({ data }: A<{ id: string }>) => {
  await set(K.q, (await quotes()).filter((q) => q.id !== data.id));
  return { ok: true };
};

export const getKwhPrice = async (_?: A) => ({ kwh_price: (await get<number>(K.kwh)) ?? 290 });

export const setKwhPrice = async ({ data }: A<{ price: number }>) => {
  if (!(data.price > 0)) throw new Error("سعر غير صحيح");
  await set(K.kwh, data.price);
  return { kwh_price: data.price };
};
