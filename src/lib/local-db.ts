// Catalog and settings live on this device (IndexedDB); customers and quotes are shared in Lovable Cloud.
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

// Customers and quotes are shared by everyone using the app, so they live in Lovable Cloud.
const sb = async () => (await import("@/integrations/supabase/client")).supabase;
const fail = (e: { message: string } | null) => { if (e) throw new Error("تعذر الاتصال بقاعدة البيانات: " + e.message); };

// Quotes and customers saved on this device before sharing existed are uploaded once.
let pushed: Promise<void> | null = null;
const pushLocal = () => (pushed ??= (async () => {
  if (await get<boolean>("rafal:pushed-cloud")) return;
  const db = await sb();
  const cu = await customers(), qs = await quotes();
  if (cu.length) fail((await db.from("customers").upsert(cu.map(({ id, phone, name, city, last_message, last_at, created_at }) => ({ id, phone, name, city, last_message, last_at, created_at })), { onConflict: "phone", ignoreDuplicates: true })).error);
  const { data: ids } = await db.from("customers").select("id");
  const known = new Set((ids ?? []).map((r) => r.id));
  if (qs.length) fail((await db.from("quotes").upsert(qs.map((q) => ({ ...q, customer_id: q.customer_id && known.has(q.customer_id) ? q.customer_id : null, items: q.items as never, updated_at: q.updated_at ?? q.created_at })), { onConflict: "id", ignoreDuplicates: true })).error);
  await set("rafal:pushed-cloud", true);
})().catch((e) => { pushed = null; console.error(e); }));

export const listCustomers = async (_?: A): Promise<Customer[]> => {
  await pushLocal();
  const { data, error } = await (await sb()).from("customers").select("*").order("last_at", { ascending: false }).limit(1000);
  fail(error); return (data ?? []) as Customer[];
};

async function upsertCustomer(phone: string, name?: string | null, city?: string | null, last_message?: string) {
  const db = await sb();
  const { data: ex, error } = await db.from("customers").select("id").eq("phone", phone).maybeSingle();
  fail(error);
  if (ex) {
    fail((await db.from("customers").update({ ...(name ? { name } : {}), ...(city ? { city } : {}), last_at: now() }).eq("id", ex.id)).error);
    return ex.id;
  }
  const { data: c, error: e2 } = await db.from("customers").insert({ phone, name: name || null, city: city || null, last_message: last_message ?? null }).select("id").single();
  fail(e2); return c!.id;
}

export const ensureCustomerByPhone = async ({ data }: A<{ phone: string; name?: string | undefined; city?: string | undefined }>) => ({ id: await upsertCustomer(data.phone, data.name, data.city) });

export const deleteCustomer = async ({ data }: A<{ id: string }>) => {
  fail((await (await sb()).from("customers").delete().eq("id", data.id)).error);
  return { ok: true };
};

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
  if (!customer_id && (name || data.phone?.trim())) customer_id = await upsertCustomer(data.phone?.trim() || (name ? "name:" + name : `q-${Date.now()}`), name, data.city, "عرض سعر");
  const db = await sb();
  const row = { customer_id, customer_name: data.customer_name, phone: data.phone, city: data.city, notes: data.notes, items: data.items as never, total: data.items.reduce((s, i) => s + i.price * i.qty, 0), updated_at: now() };
  if (data.id) {
    const { data: up, error } = await db.from("quotes").update(row).eq("id", data.id).select("id, quote_no").maybeSingle();
    fail(error);
    if (up) return up;
  }
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  const quote_no = `RAFAL-Q-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const { data: q, error } = await db.from("quotes").insert({ ...row, quote_no }).select("id, quote_no").single();
  fail(error); return q!;
};

export const listQuotes = async (_?: A): Promise<Quote[]> => {
  await pushLocal();
  const { data, error } = await (await sb()).from("quotes").select("*").order("updated_at", { ascending: false }).limit(1000);
  fail(error);
  return (data ?? []).map((q) => ({ ...q, total: Number(q.total), items: (q.items ?? []) as unknown as QuoteItem[] }));
};

export const deleteQuote = async ({ data }: A<{ id: string }>) => {
  fail((await (await sb()).from("quotes").delete().eq("id", data.id)).error);
  return { ok: true };
};

export const getKwhPrice = async (_?: A) => ({ kwh_price: (await get<number>(K.kwh)) ?? 290 });

export const setKwhPrice = async ({ data }: A<{ price: number }>) => {
  if (!(data.price > 0)) throw new Error("سعر غير صحيح");
  await set(K.kwh, data.price);
  return { kwh_price: data.price };
};
