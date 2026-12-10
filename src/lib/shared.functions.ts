import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db, gateSession, passwordMatches } from "./gate.server";

const fail = (e: { message: string } | null) => { if (e) { console.error(e); throw new Error("تعذر الاتصال بقاعدة البيانات"); } };
const now = () => new Date().toISOString();
const str = z.string().max(500).nullable();
const item = z.object({ key: z.string().max(200), name: z.string().max(2000), unit: z.string().max(100).nullable(), price: z.number(), qty: z.number(), specs: z.array(z.string().max(2000)).max(200) }).passthrough();

export const unlockApp = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const expected = process.env["SITE_PASSWORD"];
    if (!expected) throw new Error("SITE_PASSWORD is not set");
    if (!passwordMatches(data.password, expected)) return { ok: false as const };
    await (await gateSession()).update({ unlocked: true });
    return { ok: true as const };
  });

export const isUnlocked = createServerFn({ method: "GET" }).handler(async () => ({ unlocked: !!(await gateSession()).data.unlocked }));

export const lockApp = createServerFn({ method: "POST" }).handler(async () => { await (await gateSession()).clear(); return { ok: true }; });

async function upsertCustomer(phone: string, name?: string | null, city?: string | null, last_message?: string) {
  const sb = await db();
  const { data: ex, error } = await sb.from("customers").select("id").eq("phone", phone).maybeSingle();
  fail(error);
  if (ex) {
    fail((await sb.from("customers").update({ ...(name ? { name } : {}), ...(city ? { city } : {}), last_at: now() }).eq("id", ex.id)).error);
    return ex.id;
  }
  const { data: c, error: e2 } = await sb.from("customers").insert({ phone, name: name || null, city: city || null, last_message: last_message ?? null }).select("id").single();
  fail(e2); return c!.id;
}

export const listCustomersFn = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await (await db()).from("customers").select("*").order("last_at", { ascending: false }).limit(1000);
  fail(error); return data ?? [];
});

export const ensureCustomerFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ phone: z.string().min(1).max(200), name: z.string().max(500).optional(), city: z.string().max(500).optional() }).parse(d))
  .handler(async ({ data }) => ({ id: await upsertCustomer(data.phone, data.name, data.city) }));

export const deleteCustomerFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => { fail((await (await db()).from("customers").delete().eq("id", data.id)).error); return { ok: true }; });

export const saveQuoteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid().nullable().optional(), customer_id: z.string().uuid().nullable(), customer_name: str, phone: str, city: str, notes: z.string().max(10000).nullable(), items: z.array(item).max(500) }).parse(d))
  .handler(async ({ data }) => {
    let customer_id = data.customer_id;
    const name = data.customer_name?.trim() || null;
    if (!customer_id && (name || data.phone?.trim())) customer_id = await upsertCustomer(data.phone?.trim() || (name ? "name:" + name : `q-${Date.now()}`), name, data.city, "عرض سعر");
    const sb = await db();
    const row = { customer_id, customer_name: data.customer_name, phone: data.phone, city: data.city, notes: data.notes, items: data.items as never, total: data.items.reduce((s, i) => s + i.price * i.qty, 0), updated_at: now() };
    if (data.id) {
      const { data: up, error } = await sb.from("quotes").update(row).eq("id", data.id).select("id, quote_no").maybeSingle();
      fail(error);
      if (up) return up;
    }
    const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
    const quote_no = `RAFAL-Q-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    const { data: q, error } = await sb.from("quotes").insert({ ...row, quote_no }).select("id, quote_no").single();
    fail(error); return q!;
  });

export const listQuotesFn = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await (await db()).from("quotes").select("*").order("updated_at", { ascending: false }).limit(1000);
  fail(error);
  return (data ?? []).map((q) => ({ ...q, total: Number(q.total), items: JSON.stringify(q.items ?? []) }));
});

export const deleteQuoteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => { fail((await (await db()).from("quotes").delete().eq("id", data.id)).error); return { ok: true }; });

// One-time upload of quotes/customers that older versions kept only on the device.
export const importLocalFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    customers: z.array(z.object({ id: z.string().uuid(), phone: z.string().max(200), name: str, city: str, last_message: z.string().max(2000).nullable(), last_at: z.string(), created_at: z.string() })).max(5000),
    quotes: z.array(z.object({ id: z.string().uuid(), quote_no: z.string().max(100), customer_id: z.string().uuid().nullable(), customer_name: str, phone: str, city: str, notes: z.string().max(10000).nullable(), items: z.array(item).max(500), total: z.number(), created_at: z.string(), updated_at: z.string() })).max(5000),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await db();
    if (data.customers.length) fail((await sb.from("customers").upsert(data.customers, { onConflict: "phone", ignoreDuplicates: true })).error);
    const { data: ids } = await sb.from("customers").select("id");
    const known = new Set((ids ?? []).map((r) => r.id));
    if (data.quotes.length) fail((await sb.from("quotes").upsert(data.quotes.map((q) => ({ ...q, items: q.items as never, customer_id: q.customer_id && known.has(q.customer_id) ? q.customer_id : null })), { onConflict: "id", ignoreDuplicates: true })).error);
    return { ok: true };
  });
