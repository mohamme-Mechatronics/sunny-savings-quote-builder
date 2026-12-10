import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyAutoRules, type CatItem } from "@/lib/auto-rules";
import { useQuery } from "@tanstack/react-query";
import { Search, FilePlus2, Save, Minus, Plus, Trash2, Check, Zap, Battery, Sun, Box, ShieldCheck, Server, Home, Cpu, Cable, Wrench, Printer, History, Share2, X, Download, Droplets } from "lucide-react";
import { listCatalog, listCustomers, saveQuote, listQuotes, ensureCustomerByPhone, getKwhPrice, setKwhPrice } from "@/lib/local-db";
import { BOT_PRESETS } from "@/lib/bot-presets";
import { findQuotePageCut } from "@/lib/quote-page-cuts";
import { drawQuoteImages, measureQuoteImages, type QuoteRasterImage } from "@/lib/quote-raster-images";
import { sectionsOf } from "@/lib/catalog-sections";
import { bidiName, nameParts } from "@/lib/bidi";
import { ItemName } from "@/components/ItemName";

type Row = Awaited<ReturnType<typeof listCatalog>>[number];
type Line = { key: string; name: string; unit: string | null; price: number; qty: number; specs: string[]; auto?: boolean };

export const TABLES: { k: string; t: string; i: typeof Zap }[] = [
  { k: "inverters", t: "الإنفرترات", i: Zap },
  { k: "batteries", t: "البطاريات", i: Battery },
  { k: "battery_controls", t: "كنترولات وحماية البطاريات", i: ShieldCheck },
  { k: "panels", t: "الألواح الشمسية", i: Sun },
  { k: "racks", t: "راكات وكبائن التخزين", i: Server },
  { k: "cables", t: "الكنشات والكابلات", i: Cable },
  { k: "pumps", t: "الغطاسات", i: Droplets },
  { k: "dc_protection", t: "قواطع وحمايات DC", i: ShieldCheck },
  { k: "ac_protection", t: "قواطع وحمايات AC ومفاتيح التحويل", i: Zap },
  { k: "distribution_boxes", t: "طبالين وصناديق التوزيع والووتر بروف", i: Box },
  { k: "custom", t: "أصناف مخصصة وخدمات", i: Wrench },
];

export type Cur = "USD" | "SAR" | "YER";
export const CURS: Record<Cur, { label: string; sym: string; name: string }> = {
  USD: { label: "دولار", sym: "$", name: "الدولار الأمريكي" },
  SAR: { label: "سعودي", sym: "ر.س", name: "الريال السعودي" },
  YER: { label: "يمني", sym: "ر.ي", name: "الريال اليمني" },
};
// Catalog prices are stored in USD; the chosen currency multiplies them by its rate (units per 1 USD).
let CUR: { c: Cur; rate: number } = { c: "USD", rate: 1 };
// Only the Arabic and English company names on the quote PDF change with this switch.
export type Brand = "rafal" | "jawbi";
export const BRANDS: Record<Brand, string> = { rafal: "رافــــــــال", jawbi: "الجوبي" };
const ENGLISH_BRANDS: Record<Brand, string> = { rafal: "Rafal", jawbi: "AL-Jobi" };
const BRAND_TELS: Record<Brand, string> = {
  rafal: "784127775 – 784127774 – 02356987",
  jawbi: "779222268 – 778222290 – 01222290",
};
let BRAND: Brand = "rafal";
const usd = (n: number) => { const v = n * CUR.rate; return CUR.c === "USD" ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + CURS[CUR.c].sym; };
// Racks section: EVE and HITHIUM rack rows are shown under their own cell button; other racks show under both.
export const rackCellOk = (key: string, cell: "EVE" | "HITHIUM") =>
  key.startsWith("RACK_EVE_") ? cell === "EVE" : key.startsWith("RACK_HITHIUM_") ? cell === "HITHIUM" : true;
const specsOf = (r: Row) => (Array.isArray(r.specs) ? (r.specs as unknown[]).map(String) : []);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

const money = (n: number) => { const v = (n * CUR.rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return v + " " + CURS[CUR.c].sym; };
// Yemeni numbers are typed as 9 digits (or with a leading 0); the 967 country code is added.
export const yemenPhone = (raw: string) => {
  const d = raw.replace(/\D/g, "").replace(/^00/, "");
  if (/^\d{9}$/.test(d)) return "967" + d;
  if (/^0\d{9}$/.test(d)) return "967" + d.slice(1);
  return d;
};
const plain = (n: number) => (n * CUR.rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Spec printed verbatim as one continuous line, exactly as stored in the catalog.
const specRow = (s: string) => {
  const i = s.indexOf(":");
  const body = i > 0 && i < 60 ? `<b>${esc(s.slice(0, i + 1))}</b>${esc(s.slice(i + 1))}` : esc(s);
  return `<div class="sl">${body}</div>`;
};

type Preset = { type?: "res" | "com"; group: string; title: string; items: [string, number][]; lines?: Line[]; panels?: number; pw?: number };
// All ready-made systems come verbatim from the bot (names, specs, quantities, prices) — see bot-presets.ts.
export const PRESETS: Preset[] = BOT_PRESETS.map((p) => ({ ...p }));

// Links each bot line to its catalog item so ready-made systems always use live catalog prices.
export const catalogKeyFor = (l: { name: string; price: number; specs: string[] }): string | null => {
  const t = l.name + " " + l.specs.slice(0, 2).join(" ");
  const has = (s: string) => t.includes(s);
  if (has("595")) return "PV_SUNTECH_595";
  if (has("720")) return "PV_SUNTECH_720";
  if (has("ليو باور 1.6")) return "INV_LIPOWER_1_6K";
  if (has("ليو باور 6.2")) return "INV_LIPOWER_6_2K";
  if (has("RV12100")) return "BAT_RV12100";
  if (has("RV12200")) return "BAT_RV12200";
  if (has("NeoPower 4")) return "BAT_HEROEE_4K";
  if (has("UF5000")) return "BAT_UF5000";
  if (has("Fidus")) return "BAT_FIDUS_16K";
  if (has("HeroEE 16")) return "BAT_HITHIUM_16K_LV";
  for (const [m, k] of [["SUN-8K-SG02LP1", "INV_DEYE_8K_1P"], ["SUN-12K-SG01LP1", "INV_DEYE_12K_1P"], ["SUN-16K-SG01LP1", "INV_DEYE_16K_1P"], ["SUN-12K-SG04LP3", "INV_DEYE_12K_3P"], ["SUN-16K-SG05LP3", "INV_DEYE_16K_3P"], ["SUN-20K-SG05LP3", "INV_DEYE_20K_3P"]] as const) if (has(m)) return k;
  if (has("استند 100 أمبير")) return "STAND_100A";
  if (has("استند 200 أمبير")) return "STAND_200A";
  if (has("استند 314 أمبير")) return "STAND_314A";
  if (has("استند منظومة ليثيوم 6")) return "STAND_LITHIUM_6K";
  if (has("MC4")) return "mc4_connector";
  if (has("10 مم") && has("كابل")) return "cable_cu_1500v_10mm";
  if (has("6 مم") && has("كابل")) return "cable_cu_1500v_6mm";
  if (has("صندوق حماية - تيار مستمر") && l.price === 80) return "DCBOX_1000_2";
  if (has("صندوق حماية - تيار مستمر") && l.price === 45) return "DCBOX_1000_4_45";
  if (has("صندوق حماية - تيار مستمر") && l.price === 120) return "DCBOX_1000_4_PRO";
  if ((has("سنجل فاز") && has("لوحة حماية")) && (l.price === 35 || has("2P-63AH"))) return "ac_01";
  if (has("4P-63AH")) return "ac_03";
  if (has("4P-100AH")) return "ac_04";
  return null;
};

// Commercial presets copied from real bot quotes (exact items and quantities). Cable is always 1 m = price per metre.
type Store = { dc: [string, number][]; hv?: number; ctrl?: number; ebc?: number; bdc?: number; other?: [string, number][] };
const com = (inv: string, invQty: number, ac: string, pv: number, mc4: number, s: Store): [string, number][] => [
  ["PV_SUNTECH_720", pv], [inv, invQty],
  ...(s.hv ? [["BAT_HITHIUM_16K_HV", s.hv] as [string, number]] : []),
  ...(s.other ?? []),
  ...s.dc, [ac, 1],
  ...(s.ctrl ? [["ctrl_hithium_hv16", s.ctrl] as [string, number]] : []),
  ...(s.ebc ? [["ctrl_hithium_hv16_ebc", s.ebc] as [string, number]] : []),
  ...(s.bdc ? [["bat_protect_dc1500_250a", s.bdc] as [string, number]] : []),
  ["mc4_connector", mc4], ["cable_cu_1500v_10mm", 1],
];
const S50 = "INV_SOLIS_50K_3P_HV", S125 = "INV_SOLIS_125K_3P_HV";
const g50 = "منظومات تجارية 50 كيلو", g125 = "منظومات تجارية 125 كيلو";
const COMMERCIAL: Preset[] = [
  { type: "com", group: g50, title: "50 كيلو · 75 لوح · 4 بطارية هيثيوم (64 كيلو)", items: com(S50, 1, "ac_06", 75, 5, { dc: [["DCBOX_1500_6", 1]], hv: 4, ctrl: 1, bdc: 1 }) },
  { type: "com", group: g50, title: "2× 50 كيلو · 150 لوح · 8 بطارية هيثيوم (128 كيلو)", items: com(S50, 2, "ac_06", 150, 10, { dc: [["DCBOX_1500_10", 1]], hv: 8, ctrl: 1, ebc: 1, bdc: 1 }) },
  { type: "com", group: g50, title: "2× 50 كيلو · 180 لوح · 12 بطارية هيثيوم (192 كيلو)", items: com(S50, 2, "ac_06", 180, 12, { dc: [["DCBOX_1500_6", 2]], hv: 12, ctrl: 1, ebc: 1, bdc: 1 }) },
  { type: "com", group: g50, title: "2× 50 كيلو · 180 لوح · كبينة بايلونتك 313 كيلو", items: com(S50, 2, "ac_06", 180, 12, { dc: [["DCBOX_1500_6", 2]], other: [["CAB_PYLON_313", 1]] }) },
  { type: "com", group: g50, title: "2× 50 كيلو · 180 لوح · 13 بطارية بايلونتك M5", items: com(S50, 2, "ac_06", 180, 12, { dc: [["DCBOX_1500_6", 2]], other: [["BAT_PYLON_M5_15_68K", 13], ["KIT_M5", 1], ["RACK_M5_16", 1], ["CTRL_M5", 1]] }) },
  { type: "com", group: g125, title: "125 كيلو · 221 لوح · 12 بطارية هيثيوم (192 كيلو)", items: com(S125, 1, "ac_15", 221, 13, { dc: [["DCBOX_1500_8", 2]], hv: 12, ctrl: 1, ebc: 1, bdc: 1 }) },
  { type: "com", group: g125, title: "2× 125 كيلو · 442 لوح · 24 بطارية هيثيوم (384 كيلو)", items: com(S125, 2, "ac_15", 442, 26, { dc: [["DCBOX_1500_10", 2], ["DCBOX_1500_8", 1]], hv: 24, ctrl: 2, ebc: 2, bdc: 2 }) },
  { type: "com", group: g125, title: "2× 125 كيلو · 646 لوح · 36 بطارية هيثيوم (576 كيلو)", items: com(S125, 2, "ac_15", 646, 38, { dc: [["DCBOX_1500_10", 4]], hv: 36, ctrl: 3, ebc: 3, bdc: 3 }) },
];
PRESETS.push(...COMMERCIAL);
// Bot formulas (State Machine), fed with daily kWh directly (no ÷30):
// production = panels × panel W × 5.5 / 1000.
export const dailyProduction = (p: Preset) => p.panels ? p.panels * (p.pw ?? 720) * 5.5 / 1000 :
  p.items.reduce((s, [k, q]) => s + (k === "PV_SUNTECH_595" ? q * 595 : k === "PV_SUNTECH_720" ? q * 720 : 0), 0) * 5.5 / 1000;
// ===== Exact copy of the WhatsApp bot selection rules (State Machine) =====
// Residential: bot RES_TABLE "range" values (Excel), in the same order as the residential presets.
// Preset #6 (6.2 kW, 4 panels) is bot r6 AND r7 (identical systems), so it carries both ranges.
const RES_RANGES: number[][] = [[1.2], [2.5], [2.5], [4], [4], [5, 7.5], [13], [21], [31.7], [35.6], [55.4], [63.4], [71.3], [83.2], [106.9]];
const RES_LIST = PRESETS.filter((p) => p.type !== "com");
export const RES_MAX_DAILY = 106.9;
export const DEFAULT_KWH_PRICE = 290;
const E = 0.0001;
// resNearest: closest range; 8/12 kW never below the need; equal distances are all returned (bot tie buttons).
export const resOptions = (need: number): Preset[] => {
  let best: number | null = null;
  let out: Preset[] = [];
  RES_LIST.forEach((p, i) => {
    for (const range of RES_RANGES[i] ?? []) {
      if (/^إنفرتر (8|12) /.test(p.group) && range < need - E) continue;
      const d = Math.abs(range - need);
      if (best === null || d < best - E) { best = d; out = [p]; }
      else if (Math.abs(d - best) <= E && !out.includes(p)) out.push(p);
    }
  });
  return out;
};
// Commercial: comInvOptions (inverter sizes whose max output covers the need; small 8–20 kW first, else big)
// then comLookup per size/phase: smallest system whose daily output >= need.
const COM_LIST = PRESETS.filter((p) => p.type === "com");
const kwOf = (p: Preset) => Number((p.group.match(/(\d+(?:\.\d+)?) كيلو/) ?? [])[1] ?? 0);
const COM_SMALL = [8, 12, 16, 20];
export const comOptions = (need: number): Preset[] => {
  const maxDaily = (kw: number) => Math.max(0, ...COM_LIST.filter((p) => kwOf(p) === kw).map(dailyProduction));
  const kws = [...new Set(COM_LIST.map(kwOf))];
  const small = kws.filter((k) => COM_SMALL.includes(k));
  const big = kws.filter((k) => !COM_SMALL.includes(k));
  const smallMax = Math.max(0, ...small.map(maxDaily));
  let use = need <= smallMax && small.length ? small : big;
  if (!use.length) use = small;
  use = use.filter((k) => maxDaily(k) >= need - E).sort((a, b) => a - b);
  const out: Preset[] = [];
  for (const kw of use) {
    const groups = [...new Set(COM_LIST.filter((p) => kwOf(p) === kw).map((p) => p.group))];
    for (const g of groups) {
      const pick = COM_LIST.filter((p) => p.group === g).sort((a, b) => dailyProduction(a) - dailyProduction(b)).find((p) => dailyProduction(p) >= need - E);
      if (pick) out.push(pick);
    }
  }
  return out;
};
// Bot entry paths. Residential bill → need = bill ÷ price ÷ 30; above the largest home range → commercial.
export const optionsForResBill = (bill: number, price = DEFAULT_KWH_PRICE): Preset[] => {
  const need = bill / price / 30;
  return need > RES_MAX_DAILY + E ? comOptions(need) : resOptions(need);
};
export type ComMethod = "bill" | "kwh" | "diesel";
// Commercial (com_1 bill / com_2 kWh per month / com_3 diesel litres ÷ 0.27) → kWh/month ÷ 30.
export const optionsForCom = (m: ComMethod, v: number, price = DEFAULT_KWH_PRICE): Preset[] => {
  const kwh = m === "bill" ? v / price : m === "kwh" ? v : v / 0.27;
  const need = kwh / 30;
  // Live bot: a commercial need that fits the home range is treated exactly as residential.
  return need <= RES_MAX_DAILY + E ? resOptions(need) : comOptions(need);
};

// Three choices (app + bot): one size smaller / the right system / one size larger.
// Size order: home systems as listed, then business systems by daily production.
const SIZE_ORDER: Preset[] = [...RES_LIST, ...[...COM_LIST].sort((a, b) => dailyProduction(a) - dailyProduction(b))];
export type Tiers = { low?: Preset | undefined; rec: Preset; high?: Preset | undefined };
// Less/more stay on the SAME inverter (size + phase) as the recommended system; a missing side is simply
// omitted. Home 1.6 kW and 6.2 kW systems skip the choice entirely (recommended only).
export const NO_TIER_RES = /^إنفرتر (1\.6|6\.2) /;
export const tiersFrom = (opts: Preset[]): Tiers | null => {
  if (!opts.length) return null;
  const rec = opts[0];
  if (!rec) return null;
  if (rec.type !== "com" && NO_TIER_RES.test(rec.group)) return { rec };
  const skip = new Set(opts.map(dailyProduction));
  const r = dailyProduction(rec);
  const fam = PRESETS.filter((p) => p.group === rec.group && (p.type ?? "res") === (rec.type ?? "res") && !skip.has(dailyProduction(p))).sort((a, b) => dailyProduction(a) - dailyProduction(b));
  return { low: [...fam].reverse().find((p) => dailyProduction(p) < r), rec, high: fam.find((p) => dailyProduction(p) > r) };
};
void SIZE_ORDER;
export const tieredOptions = (path: "res" | "com", m: ComMethod, v: number, price = DEFAULT_KWH_PRICE) =>
  tiersFrom(path === "res" ? optionsForResBill(v, price) : optionsForCom(m, v, price));
// Bot-style inverter choice for business systems: sizes that cover the need, then single/three phase.
export const isThreePhase = (p: Preset) => /3 فاز/.test(p.group);
export type InvChoice = { kw: number; single?: Preset; three?: Preset };
export const inverterChoices = (opts: Preset[]): InvChoice[] => {
  if (!opts.length || !opts.every((p) => p.type === "com")) return [];
  const m = new Map<number, InvChoice>();
  for (const p of opts) { const kw = kwOf(p); const c = m.get(kw) ?? { kw }; if (isThreePhase(p)) c.three ??= p; else c.single ??= p; m.set(kw, c); }
  return [...m.values()].sort((a, b) => a.kw - b.kw);
};

export function quoteBody(no: string, cust: { name: string; phone: string; city: string }, lines: Line[], notes: string, showSpecs = true, brand: Brand = BRAND) {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const o = location.origin;
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const date = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
  const h = d.getHours() % 12 || 12;
  const stamp = `${date} ${p2(h)}:${p2(d.getMinutes())}:${p2(d.getSeconds())} ${d.getHours() >= 12 ? "PM" : "AM"}`;
  const ltr = (s: string) => `<span class="ltr">${esc(s)}</span>`;
  // The English product phrase inside an Arabic name gets its own line, in the
  // order it was written, instead of being reordered by the RTL layout.
  const nameHtml = (n: string) => {
    const { head, phrase, tail } = nameParts(n);
    if (!phrase || phrase.split(" ").length < 3) return esc(bidiName(n));
    return `${esc(head)} <span class="en">${esc(phrase)}</span>${tail ? " " + esc(tail) : ""}`;
  };
  const rows = lines.map((l, i) => `<tr class="it"><td class="c">${i + 1}</td><td class="nm"><div class="t">${nameHtml(l.name)}</div>${showSpecs && l.specs.length ? `<div class="sp">${l.specs.map(specRow).join("")}</div>` : ""}</td><td class="c">${esc(l.unit ?? "حبة")}</td><td class="c">${l.qty}</td><td class="m">${ltr(plain(l.price))}</td><td class="m"><span class="rtlm">${esc(money(l.price * l.qty))}</span></td></tr>`).join("");
  const noteList = [
    "الأسعار غير شاملة أعمال التركيب ما لم تذكر خلاف ذلك.",
    ...(lines.some((l) => /كابل/.test(l.name)) ? ["كمية الكابل بالمتر وهي تقديرية ويتم تحديد الطول النهائي حسب طبيعة الموقع."] : []),
    "عرض السعر هذا ساري لمدة أسبوع من تاريخ الإصدار.",
    ...(notes ? [notes] : []),
  ];
  const css = `.qt{font-family:Cairo,sans-serif;color:#181818;direction:rtl;width:210mm;margin:0 auto;font-size:11px;background:#fff;letter-spacing:0;word-spacing:0}
  .qt *{box-sizing:border-box;letter-spacing:0}
  .qt .ltr{direction:ltr;unicode-bidi:isolate;display:inline-block}
  .qt bdi{unicode-bidi:isolate}
  .qt .head-card{position:relative;width:208mm;height:36mm;margin:0 auto;border:1.2px solid #B5333B;border-radius:4mm;overflow:hidden;background:#fff;break-inside:avoid}
  .qt .brand{position:absolute;top:16%;height:19%;display:flex;align-items:center;font-size:14px;font-weight:800;line-height:1;white-space:nowrap;color:#181818}
  .qt .brand.ar,.qt .brand.en{display:block;top:10%;height:auto}
  .qt .brand .tag{font-size:9px;font-weight:700;line-height:1.25;margin-top:1.2mm}
  .qt .brand .tel{font-size:9px;font-weight:700;line-height:1.25;margin-top:.8mm}
  .qt .brand.ar{right:3%;text-align:right}
  .qt .brand.en{left:3%;direction:ltr;text-align:left;font-family:Cairo,sans-serif}
  .qt .rtlm{direction:rtl;unicode-bidi:isolate;white-space:nowrap}
  .qt .brand b{color:#B5333B;font-weight:800}
  .qt .hdr{width:100%;height:100%;display:block;object-fit:fill}
  .qt .info{width:206mm;border-collapse:collapse;table-layout:fixed;margin:.5mm auto 0;font-size:11px;line-height:1.2;background:#fff}
  .qt .info td{border:0;padding:.15mm 1mm;vertical-align:middle}
  .qt .info .cd{text-align:right;font-weight:500}
  .qt .info .ml{text-align:right;white-space:nowrap;color:#333}
  .qt .info .mv{text-align:left;font-weight:500;direction:ltr}
  .qt .items{width:208mm;margin:1mm auto 0;border-collapse:collapse;table-layout:fixed}
  .qt .items th{background:#B5333B;color:#fff;font-weight:800;font-size:12px;border:1px solid #181818;padding:3px;text-align:center;line-height:1.2}
  .qt .items td{border:1px solid #303030;vertical-align:top;padding:4px 5px;background:#fff}
  .qt td.c{text-align:center;font-weight:700}
  .qt td.m{text-align:center;font-weight:700;white-space:nowrap}
  .qt .t{font-weight:800;font-size:13px;line-height:1.3;margin-bottom:4px;text-align:right}
  .qt .t .en{direction:ltr;unicode-bidi:isolate}
  .qt .sp{font-size:10.5px;line-height:1.3;text-align:right}
  .qt .sp .sl{padding:2px 0 3px;border-bottom:1px dotted #9a9a9a;unicode-bidi:plaintext}.qt .sp .sl:last-child{border-bottom:0}
  .qt .sp b{font-weight:700;color:#181818}
  .qt thead{display:table-header-group}.qt tr.it,.qt .t,.qt .sl,.qt .tot{break-inside:avoid}
  .qt .tot td{font-weight:800;font-size:13px;padding:5px;border:1px solid #303030;background:#d9d9d9}
  .qt .tot .lbl{text-align:center}
  .qt .tot td.m{color:#B5333B;text-align:left}
  .qt .notes{width:204mm;font-size:10.5px;margin:4mm auto 0;line-height:1.8;color:#181818}
  .qt .notes b{color:#181818;text-decoration:underline}
  .qt .ft{width:208mm;border-collapse:collapse;table-layout:fixed;margin:3mm auto 0;border-top:1px solid currentColor;font-size:8px;direction:rtl;break-inside:avoid}
  .qt .ft td{padding:.9mm 1.5mm;vertical-align:top;text-align:right;line-height:1.45}
  .qt .ft .qr{width:14mm;padding:0 1mm}
  .qt .ft img{width:12mm;height:auto;display:block}
  .qt .ft .contact{font-weight:700}
  .qt .ft .ft-title{display:block;font-size:8.5px;font-weight:800;margin-bottom:.3mm}
  .qt .ft a{color:inherit;text-decoration:none}
  .qt .ft .qr{vertical-align:middle}
  .qt .ft .meta{border-top:1px solid currentColor;padding:.4mm 1.5mm;font-size:7px;text-align:center}
  .qt .ft .meta-row{display:flex;align-items:center;justify-content:space-between;gap:2mm}
  .qt .ft .meta-row>span{white-space:nowrap}`;
  const html = `<div class="qt"><div class="head-card"><img class="hdr" src="${o}/files/quote-header.jpg"><div class="brand ar"><div><b>${BRANDS[brand]}</b>&nbsp;للتجارة والطاقة المتجددة</div><div class="tag">أنظمة الطاقة الشمسية · الكترونيات · غطاسات · كهربائيات</div><div class="tel">للتواصل: <span class="ltr">${BRAND_TELS[brand]}</span></div></div><div class="brand en"><div><b>${ENGLISH_BRANDS[brand]}</b>&nbsp;Trading &amp; Renewable Energy</div><div class="tag">Solar Energy Systems · Electronics · Pumps · Electrical</div><div class="tel">Contact: <span class="ltr">${BRAND_TELS[brand]}</span></div></div></div>
  <table class="info"><colgroup><col style="width:43%"><col style="width:31%"><col style="width:26%"></colgroup><tbody>
  <tr><td class="cd">الأخــوة / ${esc(cust.name || "...........")}</td><td class="ml">عملة العرض :</td><td class="mv">${esc(CURS[CUR.c].name)}</td></tr>
  <tr><td class="cd">الموقع : ${esc(cust.city || "—")}</td><td class="ml">تاريخ عرض السعر :</td><td class="mv">${ltr(date)}</td></tr>
  <tr><td class="cd">رقم الموبايل : ${cust.phone ? ltr("+" + cust.phone.replace(/^\+/, "")) : "—"}</td><td class="ml">رقم عرض السعر :</td><td class="mv">${ltr(no)}</td></tr>
  </tbody></table>
  <table class="items"><colgroup><col style="width:28px"><col><col style="width:58px"><col style="width:52px"><col style="width:90px"><col style="width:96px"></colgroup>
  <thead><tr><th>م</th><th>${showSpecs ? "اسم الصنف والمواصفات" : "اسم الصنف"}</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
  <tbody>${rows}<tr class="tot"><td colspan="5" class="lbl">الإجمالي</td><td class="m"><span class="rtlm">${esc(money(total))}</span></td></tr></tbody></table>
  <div class="notes"><b>ملاحظات:</b> ${noteList.map((n, i) => `${i + 1}. ${esc(n)}`).join("<br>")}</div></div>`;
  const footer = `<table class="ft"><colgroup><col style="width:70mm"><col style="width:66mm"><col style="width:58mm"><col style="width:14mm"></colgroup><tbody><tr>
  <td><b class="ft-title">فروع رافال</b>صنعاء: شعوب – أمام مدرسة الخنساء<br>عدن: شارع عبد القوي</td>
  <td class="contact"><b class="ft-title">التواصل</b>موبايل / واتساب: <span class="ltr"><a href="https://wa.me/967779222268">779222268</a> – <a href="https://wa.me/967778222290">778222290</a></span><br>هاتف ثابت: <span class="ltr"><a href="tel:+9671222268">01-222268</a> – <a href="tel:+9671222290">01-222290</a></span></td>
  <td><b class="ft-title">الموقع والبريد</b><a class="ltr" href="https://rafalsolar.com">rafalsolar.com</a><br><a class="ltr" href="mailto:rafalyemen@gmail.com">rafalyemen@gmail.com</a></td>
  <td class="qr"><img src="${o}/files/quote-qr.jpg" alt="رمز QR"></td></tr>
  <tr><td colspan="4" class="meta"><div class="meta-row"><span>طبع بواسطة: رافال</span><span>الصفحة: <span class="pages">1 / 1</span></span><span>تاريخ ووقت الطباعة: ${ltr(stamp)}</span></div></td></tr></tbody></table>`;
  return { css, html, footer };
}

function quoteHtml(no: string, cust: { name: string; phone: string; city: string }, lines: Line[], notes: string, showSpecs = true) {
  const { css, html, footer } = quoteBody(no, cust, lines, notes, showSpecs);
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(no)}</title><style>@page{size:A4;margin:0}body{margin:0;padding:2mm 0 0}${css}</style></head><body>${html}<div class="qt">${footer}</div><script>document.fonts.ready.then(()=>setTimeout(()=>print(),300))</script></body></html>`;
}

const toDataUrl = async (url: string) => {
  // Prefer the installed on-device copy even when a connection is available.
  const cached = "caches" in window ? await caches.match(url) : undefined;
  const response = cached ?? await fetch(url);
  if (!response.ok) throw new Error("ملف مطلوب لإنشاء العرض غير متاح على الهاتف");
  const b = await response.blob();
  return await new Promise<string>((r) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); });
};
let assetCache: Promise<{ fontCss: string; imgs: Record<string, string> }> | null = null;
// Fonts & images inlined as data URLs so preview and PDF render with identical fonts.
function quoteAssets() {
  if (!assetCache) assetCache = (async () => {
    const o = location.origin;
    const [ar, la, hdr, qr] = (await Promise.all([`${o}/files/fonts--cairo-ar.woff2`, `${o}/files/fonts--cairo-la.woff2`, `${o}/files/quote-header.jpg`, `${o}/files/quote-qr.jpg`].map(toDataUrl))) as [string, string, string, string];
    const ff = (src: string, range: string) => `@font-face{font-family:Cairo;font-weight:200 1000;font-style:normal;src:url(${src}) format('woff2');unicode-range:${range}}`;
    return {
      fontCss: ff(ar, "U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC") + ff(la, "U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122,U+2212"),
      imgs: { [`${o}/files/quote-header.jpg`]: hdr, [`${o}/files/quote-qr.jpg`]: qr } as Record<string, string>,
    };
  })().catch((e) => { assetCache = null; throw e; });
  return assetCache;
}

async function quoteDoc(no: string, cust: { name: string; phone: string; city: string }, lines: Line[], notes: string, showSpecs = true) {
  const { css, html, footer } = quoteBody(no, cust, lines, notes, showSpecs);
  const { fontCss, imgs } = await quoteAssets();
  let h = html, f = footer;
  for (const [u, d] of Object.entries(imgs)) { h = h.split(u).join(d); f = f.split(u).join(d); }
  return { css: fontCss + css, html: h, footer: f };
}

// Render via SVG foreignObject: the browser's own text engine (correct Arabic shaping & bidi).
async function quoteRaster(css: string, html: string, W: number, H: number, scale: number, images: QuoteRasterImage[]) {
  const element = new DOMParser().parseFromString(`<div xmlns="http://www.w3.org/1999/xhtml" dir="rtl" style="width:${W}px;background:transparent"><style>${css}.qt,.qt .head-card{background:transparent}</style>${html}</div>`, "text/html").body.firstElementChild;
  if (!element) throw new Error("تعذر إنشاء صورة العرض");
  // Keep the image spaces in the text layout, but never rely on WebKit to
  // paint images nested inside foreignObject. Paint them directly below.
  [...element.querySelectorAll("img")].forEach((image, index) => {
    const placement = images[index];
    if (!placement) throw new Error("تعذر تحديد موضع صورة العرض");
    image.removeAttribute("src");
    image.style.width = `${placement.width}px`;
    image.style.height = `${placement.height}px`;
    image.style.visibility = "hidden";
  });
  const xhtml = new XMLSerializer().serializeToString(element);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  await new Promise((r) => setTimeout(r, 100));
  const canvas = document.createElement("canvas");
  canvas.width = W * scale; canvas.height = H * scale;
  const cx = canvas.getContext("2d"); if (!cx) throw new Error("تعذر إنشاء صورة العرض");
  cx.fillStyle = "#fff"; cx.fillRect(0, 0, canvas.width, canvas.height);
  await drawQuoteImages(cx, images, scale);
  cx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function quotePdfBase64(no: string, cust: { name: string; phone: string; city: string }, lines: Line[], notes: string, showSpecs = true) {
  const { css, html, footer } = await quoteDoc(no, cust, lines, notes, showSpecs);
  const W = 794; // Full A4 width (210mm) at 96dpi.
  const scale = 2.5;
  // Measure height, safe page-break positions and the repeated footer with the real browser layout.
  const frame = document.createElement("iframe");
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;height:1200px;border:0`;
  document.body.appendChild(frame);
  let H = 1100;
  let footerH = 90;
  let tableBox: { top: number; bottom: number; left: number; right: number } | null = null;
  let edges: number[] = [];
  let mainImages: QuoteRasterImage[] = [];
  let footerImages: QuoteRasterImage[] = [];
  try {
    const doc = frame.contentDocument; if (!doc) throw new Error("تعذر إنشاء العرض");
    doc.open();
    doc.write(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}.footer-only .ft{margin-top:0!important}${css}</style></head><body><div class="measure-main">${html}</div><div class="qt footer-only">${footer}</div></body></html>`);
    doc.close();
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
    await new Promise((r) => setTimeout(r, 150));
    const main = doc.querySelector(".measure-main .qt");
    const foot = doc.querySelector(".footer-only .ft");
    if (!main || !foot) throw new Error("تعذر قياس عرض السعر");
    mainImages = measureQuoteImages(main);
    footerImages = measureQuoteImages(foot);
    const qtRect = main.getBoundingClientRect();
    H = Math.ceil(qtRect.height) + 4;
    footerH = Math.ceil(foot.getBoundingClientRect().height) + 2;
    const tableRect = (doc.querySelector(".items") as HTMLElement).getBoundingClientRect();
    tableBox = { top: tableRect.top - qtRect.top, bottom: tableRect.bottom - qtRect.top, left: tableRect.left - qtRect.left, right: tableRect.right - qtRect.left };
    // Vertical table borders run through every row; ignore them when looking for blank bands.
    edges = [...new Set([...doc.querySelectorAll(".measure-main .items td, .measure-main .items th")].flatMap((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left - qtRect.left), Math.round(r.right - qtRect.left)]; }))];
  } finally { frame.remove(); }

  // Render with spare room: the image layout can run taller than the measured one, which cut off the total.
  const full = await quoteRaster(css, html, W, H + 400, scale, mainImages);
  const fx = full.getContext("2d");
  if (!fx) throw new Error("تعذر قراءة صورة الفاتورة");
  const px = fx.getImageData(0, 0, full.width, full.height).data;
  let last = full.height - 1;
  outer: for (; last > 0; last--) { const o = last * full.width * 4; for (let x = 0; x < full.width; x++) { const k = o + x * 4; if ((px[k] ?? 255) * 0.3 + (px[k + 1] ?? 255) * 0.59 + (px[k + 2] ?? 255) * 0.11 < 245) break outer; } }
  const canvas = document.createElement("canvas"); canvas.width = full.width; canvas.height = Math.min(full.height, last + Math.ceil(6 * scale));
  const cx = canvas.getContext("2d"); if (!cx) throw new Error("تعذر إنشاء صورة العرض"); cx.drawImage(full, 0, 0);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const mx = 0, my = 2, pw = 210;
  const pxPerMm = canvas.width / pw;
  const footerMm = footerH * scale / pxPerMm;
  const footerY = 297 - footerMm;
  const pagePx = Math.floor((footerY - my - 2) * pxPerMm);
  const table = tableBox ? { top: tableBox.top * scale, bottom: tableBox.bottom * scale, left: tableBox.left * scale, right: tableBox.right * scale } : null;
  const slices: { y: number; h: number }[] = [];
  for (let y = 0; y < canvas.height - 2;) {
    let h = Math.min(pagePx, canvas.height - y);
    if (y + h < canvas.height) {
      // Cut only through a blank pixel band so no text or row is ever sliced.
      const lo = Math.floor(y), limit = Math.floor(y + h);
      const band = cx.getImageData(0, lo, canvas.width, limit - lo).data;
      const skip = new Uint8Array(canvas.width);
      for (const e of edges) for (let x = Math.floor((e - 1) * scale); x <= Math.ceil((e + 1) * scale); x++) if (x >= 0 && x < canvas.width) skip[x] = 1;
      const blank = (row: number) => {
        const offset = (row - lo) * canvas.width * 4;
        for (let x = 0; x < canvas.width; x++) {
          if (skip[x]) continue;
          const k = offset + x * 4;
          const r = band[k] ?? 255, g = band[k + 1] ?? 255, b = band[k + 2] ?? 255;
          if (r * 0.3 + g * 0.59 + b * 0.11 < 220) return false;
        }
        return true;
      };
      h = findQuotePageCut(y, limit, blank) - y;
    }
    slices.push({ y, h });
    y += h;
  }
  for (const [i, slice] of slices.entries()) {
    const { y, h } = slice;
    const c = document.createElement("canvas"); c.width = canvas.width; c.height = h;
    const ctx = c.getContext("2d"); if (!ctx) throw new Error("تعذر إنشاء صورة العرض"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, h); ctx.drawImage(canvas, 0, -y);
    // Close the table at every page edge; an unavoidable split never leaves an open-ended table.
    if (table && y < table.bottom && y + h > table.top) {
      ctx.strokeStyle = "#303030";
      ctx.lineWidth = Math.max(2, scale);
      if (y > table.top + 2) {
        ctx.beginPath(); ctx.moveTo(table.left, 1); ctx.lineTo(table.right, 1); ctx.stroke();
      }
      if (y + h < table.bottom - 2) {
        ctx.beginPath(); ctx.moveTo(table.left, h - 1); ctx.lineTo(table.right, h - 1); ctx.stroke();
      }
    }
    if (i) pdf.addPage();
    pdf.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", mx, my, pw, h / pxPerMm);
    const numbered = footer.replace('<span class="pages">1 / 1</span>', `<span class="pages">${i + 1} / ${slices.length}</span>`);
    const fc = await quoteRaster(css + ".qt .ft{margin-top:0!important}", `<div class="qt">${numbered}</div>`, W, footerH, scale, footerImages.map((image) => ({ ...image, x: image.x + (W - 208 * 96 / 25.4) / 2 })));
    pdf.addImage(fc.toDataURL("image/jpeg", 0.95), "JPEG", 0, footerY, pw, footerMm);
  }
  const encoded = pdf.output("datauristring").split(",")[1];
  if (!encoded) throw new Error("تعذر إنشاء PDF");
  return encoded;
}

export function QuoteBuilder({ pw, initialCustomerId, openQuoteId, onOpened }: { pw: string; initialCustomerId?: string | null; openQuoteId?: string | null; onOpened?: () => void }) {
  const listC = listCatalog, listCu = listCustomers, save = saveQuote, listQ = listQuotes, ensureC = ensureCustomerByPhone;
  const [sharePhone, setSharePhone] = useState("");
  const { data: rows = [] } = useQuery(({ queryKey: ["catalog"], queryFn: () => listC({ data: { pw } }) }));
  const { data: customers = [], refetch: refetchCu } = useQuery(({ queryKey: ["quote-customers"], queryFn: () => listCu({ data: { pw } }) }));
  const { data: quotes = [], refetch: refetchQ } = useQuery(({ queryKey: ["quotes"], queryFn: () => listQ({ data: { pw } }) }));

  const [active, setActive] = useState("inverters");
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [custId, setCustId] = useState<string | null>(initialCustomerId ?? null);
  const [cust, setCust] = useState({ name: "", phone: "", city: "" });
  const [notes, setNotes] = useState("");
  const [showSpecs, setShowSpecs] = useState(true);
  const [custom, setCustom] = useState({ name: "", price: "", unit: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showHist, setShowHist] = useState(false);
  const [presetTab, setPresetTab] = useState<"res" | "com">("res");
  const [daily, setDaily] = useState("");
  const [path, setPath] = useState<"res" | "com" | null>(null);
  const [comM, setComM] = useState<ComMethod | null>(null);
  const [tiers, setTiers] = useState<Tiers | null>(null);
  const [invs, setInvs] = useState<InvChoice[] | null>(null);
  const [invKw, setInvKw] = useState<InvChoice | null>(null);
  const getKwh = getKwhPrice;
  const saveKwh = setKwhPrice;
  const { data: kwhData, refetch: refetchKwh } = useQuery(({ queryKey: ["kwh_price"], queryFn: () => getKwh({ data: { pw } }) }));
  const kwhPrice = kwhData?.kwh_price ?? DEFAULT_KWH_PRICE;
  const [kwhEdit, setKwhEdit] = useState<string | null>(null);
  const saveKwhPrice = async () => {
    const v = Number(kwhEdit);
    if (!(v > 0)) return setMsg("سعر غير صحيح");
    try { await saveKwh({ data: { pw, price: v } }); await refetchKwh(); setKwhEdit(null); setMsg(`تم حفظ سعر الكيلووات: ${v} ريال`); }
    catch (e) { setMsg((e as Error).message); }
  };
  const [cur, setCurS] = useState<Cur>("USD");
  const [rates, setRates] = useState<Record<Cur, number>>({ USD: 1, SAR: 3.8, YER: 535 });
  useEffect(() => { try { const r = JSON.parse(localStorage.getItem("rafal_rates_v2") ?? "null"); if (r) setRates((p) => ({ ...p, ...r, USD: 1 })); const c = localStorage.getItem("rafal_cur") as Cur | null; if (c && CURS[c]) setCurS(c); } catch { /* ignore */ } }, []);
  CUR = { c: cur, rate: rates[cur] || 1 };
  const setCur = (c: Cur) => { setCurS(c); localStorage.setItem("rafal_cur", c); };
  const [brand, setBrandS] = useState<Brand>("rafal");
  useEffect(() => { const b = localStorage.getItem("rafal_brand") as Brand | null; if (b && BRANDS[b]) setBrandS(b); }, []);
  BRAND = brand;
  const setBrand = (b: Brand) => { setBrandS(b); localStorage.setItem("rafal_brand", b); };
  const [cell, setCell] = useState<"EVE" | "HITHIUM">("EVE");
  const [rateTxt, setRateTxt] = useState<string | null>(null);
  const setRate = (c: Cur, v: number) => setRates((p) => { const n = { ...p, [c]: v }; localStorage.setItem("rafal_rates_v2", JSON.stringify(n)); return n; });
  const [share, setShare] = useState(false);
  const [shareQ, setShareQ] = useState("");

  const items = useMemo(() => rows.filter((r) => r.kind === "item" && r.active), [rows]);
  const byCat = useMemo(() => {
    const m: Record<string, Row[]> = {};
    for (const r of items) {
      for (const section of sectionsOf(r.key, r.category)) (m[section] ??= []).push(r);
    }
    return m;
  }, [items]);
  const list = (active === "custom" ? [] : byCat[active] ?? []).filter((r) => active !== "racks" || rackCellOk(r.key, cell)).filter((r) => !q || (r.name + r.key).toLowerCase().includes(q.toLowerCase()));
  const chosen = Object.values(lines);
  const total = chosen.reduce((s, l) => s + l.price * l.qty, 0);
  const countIn = (k: string) => chosen.filter((l) => (k === "custom" ? l.key.startsWith("CUSTOM_") : byCat[k]?.some((r) => r.key === l.key))).length;

  const toggle = (r: Row) => setLines((p) => {
    const n = { ...p };
    if (n[r.key]) delete n[r.key];
    else n[r.key] = { key: r.key, name: r.name, unit: r.unit, price: Number(r.price ?? 0), qty: 1, specs: specsOf(r) };
    return n;
  });
  const setQty = (k: string, qty: number) => setLines((p) => (p[k] ? { ...p, [k]: { ...p[k], qty: Math.max(1, qty || 1), auto: false } } : p));
  // Auto-add rules from the catalog: matching items join the quote; a deleted auto item stays out of this quote.
  const [quoteType, setQuoteType] = useState<"res" | "com" | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const withAuto = (ls: Line[], t = quoteType, skip = dismissed) => applyAutoRules(ls, rows as CatItem[], catalogKeyFor, t, skip);
  useEffect(() => {
    if (!rows.length) return;
    const cur = Object.values(lines), next = withAuto(cur);
    const sig = (ls: Line[]) => ls.filter((l) => l.auto).map((l) => l.key + ":" + l.qty).sort().join("|");
    if (sig(cur) !== sig(next) || cur.filter((l) => !l.auto).length !== next.filter((l) => !l.auto).length) setLines(Object.fromEntries(next.map((l) => [l.key, l])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, rows, quoteType, dismissed]);
  const [swapKey, setSwapKey] = useState<string | null>(null);
  const [editNote, setEditNote] = useState(false);
  const chosenRef = useRef<HTMLHeadingElement>(null);
  const setPriceLocal = (k: string, price: number) => setLines((p) => (p[k] ? { ...p, [k]: { ...p[k], price: Math.max(0, price || 0) } } : p));
  const catOfKey = (k: string) => items.find((r) => r.key === k)?.category;
  const swapLine = (oldKey: string, r: Row) => setLines((p) => {
    const old = p[oldKey]; if (!old) return p;
    const n: Record<string, Line> = {};
    for (const [k, v] of Object.entries(p)) {
      if (k === oldKey) n[r.key] = { key: r.key, name: r.name, unit: r.unit, price: Number(r.price ?? 0), qty: old.qty + (r.key !== oldKey ? (p[r.key]?.qty ?? 0) : 0), specs: specsOf(r) };
      else if (k !== r.key) n[k] = v;
    }
    return n;
  });
  const closePreview = () => { setPreview(null); setEditNote(true); setTimeout(() => chosenRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const remove = (k: string) => { if (lines[k]?.auto) setDismissed((s) => new Set(s).add(k)); setLines((p) => { const n = { ...p }; delete n[k]; return n; }); };
  const addCustom = () => {
    const price = Number(custom.price) / CUR.rate;
    if (!custom.name.trim() || !(price >= 0)) return;
    const key = "CUSTOM_" + Date.now();
    setLines((p) => ({ ...p, [key]: { key, name: custom.name.trim(), unit: custom.unit || null, price, qty: 1, specs: [] } }));
    setCustom({ name: "", price: "", unit: "" });
  };
  const pickCustomer = (id: string) => {
    setCustId(id || null);
    const c = customers.find((x) => x.id === id);
    if (c) setCust({ name: c.name ?? "", phone: c.phone.startsWith("name:") ? "" : c.phone, city: c.city ?? "" });
  };
  if (custId && !cust.phone) {
    const c = customers.find((x) => x.id === custId);
    if (c) {
      const next = { name: c.name ?? "", phone: c.phone.startsWith("name:") ? "" : c.phone, city: c.city ?? "" };
      // A name-only customer keeps an empty phone, so re-setting it on every render would loop forever.
      if (cust.name !== next.name || cust.phone !== next.phone || cust.city !== next.city) setCust(next);
    }
  }

  const [no, setNo] = useState<string | null>(null);
  const editRef = useRef<string | null>(null);
  // Every generated or saved quote is kept on this device; reopening one keeps updating the same record.
  const persist = async (src: Line[]) => {
    const r = await save({ data: { pw, id: editRef.current, customer_id: custId, customer_name: cust.name || null, phone: cust.phone || null, city: cust.city || null, notes: notes || null, items: src } });
    editRef.current = r.id; setNo(r.quote_no); void refetchQ(); void refetchCu();
    return r.quote_no;
  };
  const [generated, setGenerated] = useState(false);
  const [preview, setPreview] = useState<{ url: string; name: string; html: string } | null>(null);
  const generate = async (src: Line[] = chosen) => {
    if (!src.length) return setMsg("اختر صنفا واحدا على الأقل");
    setBusy(true); setMsg("جارٍ إنشاء ملف PDF...");
    try {
      const num = await persist(src);
      const url = "";
      const { css, html, footer } = await quoteDoc(num, cust, src, notes, showSpecs);
      const doc = `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=794"><style>body{margin:0;background:#fff;padding:2mm 0 0}${css}</style></head><body>${html}<div class="qt">${footer}</div></body></html>`;
            setPreview({ url, name: `عرض سعر ${num} - ${cust.name || "عميل"}.pdf`, html: doc });
      setGenerated(true); setMsg(null);
      // Every customer entered on a quote goes straight into the customer base.
      const ph = yemenPhone(cust.phone);
      const key = /^\d{9,15}$/.test(ph) ? ph : cust.name.trim() ? "name:" + cust.name.trim() : "";
      if (key) {
        ensureC({ data: { pw, phone: key, name: cust.name.trim() || undefined, city: cust.city.trim() || undefined } })
          .then((r) => { setCustId(r.id); void refetchCu(); })
          .catch((e) => setMsg("تعذر حفظ العميل: " + (e as Error).message));
      }
    } catch (e) { setMsg("تعذر إنشاء PDF: " + (e as Error).message); } finally { setBusy(false); }
  };
  // Browser print engine → "Save as PDF" keeps real vector text & exact preview layout.
  const printIt = async () => {
    if (!preview) return;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    const d = f.contentDocument; if (!d) { f.remove(); return; }
    d.open();
    d.write(preview.html.replace("<head>", `<head><title>${esc(preview.name.replace(/\.pdf$/, ""))}</title>`).replace("</style>", "@page{size:A4;margin:0}@media print{body{padding:2mm 0 0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.qt .ft{break-inside:avoid}}</style>"));
    d.close();
    await d.fonts.ready;
    await Promise.all([...d.images].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
    setTimeout(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000); }, 200);
  };
  const download = async () => {
    if (!preview) return;
    setBusy(true); setMsg("جارٍ حفظ ملف PDF...");
    try {
      const num = no ?? "RAFAL-Q-" + Date.now().toString().slice(-6);
      const b64 = await quotePdfBase64(num, cust, chosen, notes, showSpecs);
      const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bin], { type: "application/pdf" }));
      a.download = preview.name; document.body.appendChild(a); a.click(); a.remove();
      setMsg(null);
    } catch (e) { setMsg("تعذر حفظ PDF: " + (e as Error).message); } finally { setBusy(false); }
  };
  void quoteHtml;
  const doShare = async (toId: string) => {
    const to = customers.find((c) => c.id === toId);
    const p = to && /^\d{9,15}$/.test(to.phone) ? to.phone : "";
    if (to) { setCustId(to.id); setCust({ name: to.name ?? "", phone: p, city: to.city ?? "" }); }
    await openWhatsApp(p, to ? { name: to.name ?? "", phone: p, city: to.city ?? "" } : undefined);
    setShare(false);
  };
  const shareToPhone = async () => {
    const p = yemenPhone(sharePhone);
    if (!/^967\d{9}$/.test(p) && !/^\d{10,15}$/.test(p)) return setMsg("رقم غير صحيح — أدخل 9 أرقام");
    setBusy(true);
    try {
      const r = await ensureC({ data: { pw, phone: p, name: cust.name || undefined } });
      setBusy(false); await doShare(r.id); setSharePhone(""); void refetchCu?.();
    } catch (e) { setMsg((e as Error).message); setBusy(false); }
  };
  const openWhatsApp = async (target?: string, who?: { name: string; phone: string; city: string }) => {
    if (!chosen.length) return setMsg("اختر صنفا واحدا على الأقل");
    const ph = yemenPhone(target ?? (sharePhone || cust.phone));
    if (ph && !/^\d{9,15}$/.test(ph)) return setMsg("رقم غير صحيح");
    setBusy(true); setMsg(null);
    try {
      const num = no ?? "RAFAL-Q-" + Date.now().toString().slice(-6);
      const b64 = await quotePdfBase64(num, who ?? cust, chosen, notes, showSpecs);
      const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const file = new File([bin], `عرض سعر ${num}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `عرض سعر ${num}` });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file); a.download = file.name; a.click();
        window.open(`https://wa.me/${ph}`, "_blank");
        setMsg("تم تنزيل الملف — أرفقه في محادثة واتساب");
      }
    } catch (e) { if ((e as Error).name !== "AbortError") setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const doSave = async () => {
    if (!chosen.length) return setMsg("اختر صنفا واحدا على الأقل");
    setBusy(true); setMsg(null);
    try {
      const n = await persist(chosen);
      setMsg(`تم الحفظ: ${n}`);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  // Only the recommended system → load it straight away (no independence step).
  const showTiers = (t: Tiers | null) => { if (t && !t.low && !t.high) { setTiers(null); loadPreset(t.rec); } else setTiers(t); };
  function loadPreset(p: Preset) {
    // Like the bot: every linked line takes name, specs, unit and price live from the catalog.
    const out: Line[] = p.lines ? p.lines.map((l) => {
      const k = catalogKeyFor(l), r = k ? items.find((x) => x.key === k) : null;
      return r ? { key: l.key, name: r.name, unit: r.unit ?? l.unit, price: Number(r.price ?? l.price), qty: l.qty, specs: specsOf(r).length ? specsOf(r) : l.specs } : { ...l };
    }) : [];
    if (!p.lines) for (const [key, qty] of p.items) {
      const r = items.find((x) => x.key === key);
      if (r) out.push({ key: r.key, name: r.name, unit: r.unit, price: Number(r.price ?? 0), qty, specs: specsOf(r) });
    }
    if (!out.length) return setMsg("أصناف هذه المنظومة غير متوفرة في قائمة الأصناف");
    const t = p.type ?? "res", full = withAuto(out, t, new Set());
    setQuoteType(t); setDismissed(new Set()); editRef.current = null; setNo(null);
    setLines(Object.fromEntries(full.map((l) => [l.key, l])));
    setShowHist(false);
    void generate(full);
  }
  const loadQuote = (qt: (typeof quotes)[number]) => {
    // Saved quotes keep their items as they were: auto lines become ordinary lines.
    const its = ((qt.items as unknown as Line[]) ?? []).map((l) => ({ ...l, auto: false }));
    setQuoteType(null); setDismissed(new Set(its.map((l) => l.key)));
    setLines(Object.fromEntries(its.map((l) => [l.key, l])));
    setCustId(qt.customer_id); setCust({ name: qt.customer_name ?? "", phone: qt.phone ?? "", city: qt.city ?? "" });
    setNotes(qt.notes ?? ""); setNo(qt.quote_no); editRef.current = qt.id; setShowHist(false);
  };
  useEffect(() => {
    if (!openQuoteId) return;
    const qt = quotes.find((x) => x.id === openQuoteId);
    if (qt) { loadQuote(qt); onOpened?.(); }
  }, [openQuoteId, quotes]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 lg:h-full lg:grid-cols-[minmax(0,1fr)_360px] lg:overflow-hidden">
      <section className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold"><FilePlus2 className="h-5 w-5 text-primary" />إنشاء عرض سعر</h2>
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {(["rafal", "jawbi"] as Brand[]).map((b) => (
              <Button variant="imported" size="imported" key={b} type="button" onClick={() => setBrand(b)} className={`rounded-lg px-3 py-1.5 font-bold ${brand === b ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`}>{b === "rafal" ? "رافال" : "الجوبي"}</Button>
            ))}
          </div>
          <div className="flex w-full flex-wrap items-center gap-1 text-xs sm:mr-auto sm:w-auto">
            <span className="text-muted-foreground">العملة:</span>
            {(Object.keys(CURS) as Cur[]).map((c) => (
              <Button variant="imported" size="imported" key={c} type="button" onClick={() => setCur(c)} className={`rounded-lg px-3 py-1.5 font-bold ${cur === c ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`}>{CURS[c].label}</Button>
            ))}
            {cur !== "USD" && <label className="flex items-center gap-1"><span className="text-muted-foreground">سعر الدولار:</span><input value={rateTxt ?? String(rates[cur])} onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"); setRateTxt(t); setRate(cur, Number(t) || 0); }} onBlur={() => setRateTxt(null)} inputMode="decimal" aria-label="سعر الصرف" className="w-16 rounded-lg border bg-card px-2 py-1 text-foreground" /></label>}
          </div>
        </div>
        {invs && !tiers && (
          <div className="rounded-xl border bg-muted/30 p-2">
            {!invKw ? (<>
              <div className="mb-1 text-xs font-bold">اختر قدرة الإنفرتر:</div>
              <div className="flex flex-wrap gap-1">
                {invs.map((c) => <Button variant="imported" size="imported" key={c.kw} type="button" onClick={() => { const only = c.single && c.three ? null : (c.single ?? c.three); if (only) { setInvs(null); showTiers(tiersFrom([only])); } else setInvKw(c); }} className="rounded-lg border bg-card px-3 py-1.5 text-xs font-bold hover:bg-muted">{c.kw} كيلو</Button>)}
              </div>
            </>) : (<>
              <div className="mb-1 text-xs font-bold">إنفرتر {invKw.kw} كيلو — سنجل أو ثري فاز؟</div>
              <div className="flex flex-wrap gap-1">
                {([["single", "سنجل فاز"], ["three", "ثري فاز"]] as const).map(([k, label]) => { const p = invKw[k]; return p ? <Button variant="imported" size="imported" key={k} type="button" onClick={() => { setInvs(null); setInvKw(null); showTiers(tiersFrom([p])); }} className="rounded-lg border bg-card px-3 py-1.5 text-xs font-bold hover:bg-muted">{label}</Button> : null; })}
                {invs.length > 1 && <Button variant="imported" size="imported" type="button" onClick={() => setInvKw(null)} className="rounded-lg bg-muted px-3 py-1.5 text-xs">رجوع</Button>}
              </div>
            </>)}
          </div>
        )}
        {tiers && (
          <div className="rounded-xl border bg-muted/30 p-2">
            <div className="mb-1 text-xs font-bold">اختر مستوى الاستقلالية:</div>
            <div className="grid gap-1 sm:grid-cols-3">
              {([["low", "أقل استقلالية"], ["rec", "موصى به"], ["high", "أكثر استقلالية"]] as const).map(([k, label]) => { const p = tiers[k]; return p ? (
                <Button variant="imported" size="imported" key={k} type="button" onClick={() => { setTiers(null); loadPreset(p); }} className={`rounded-lg border px-2 py-1.5 text-right text-xs ${k === "rec" ? "border-accent bg-accent text-accent-foreground" : "bg-card hover:bg-muted"}`}><div className="font-bold">{label}</div><div className={k === "rec" ? "text-accent-foreground/80" : "text-muted-foreground"}>{p.title}</div></Button>
              ) : null; })}
            </div>
          </div>
        )}
        {showHist && (
          <div className="max-h-96 overflow-y-auto rounded-xl border bg-muted/30 p-2 animate-in fade-in slide-in-from-top-2">
            <div className="mb-2 grid grid-cols-2 gap-1">
              {(["res", "com"] as const).map((k) => (
                <Button variant="imported" size="imported" key={k} onClick={() => setPresetTab(k)} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${presetTab === k ? "bg-accent text-accent-foreground" : "bg-card border"}`}>{k === "res" ? "منظومات سكنية" : "منظومات تجارية"}</Button>))}
            </div>
            {[...new Set(PRESETS.filter((p) => (p.type ?? "res") === presetTab).map((p) => p.group))].map((g) => (
              <div key={g} className="mb-2">
                <div className="px-2 py-1 text-xs font-bold text-primary">{g}</div>
                <div className="grid gap-1 sm:grid-cols-2">
                  {PRESETS.filter((p) => p.group === g).map((p) => (
                    <Button variant="imported" size="imported" key={p.title} onClick={() => loadPreset(p)} disabled={busy} className="rounded-lg border bg-card px-3 py-2 text-right text-sm font-semibold hover:border-primary hover:shadow disabled:opacity-50">{p.title}</Button>))}
                </div>
              </div>))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {TABLES.map((t) => { const n = countIn(t.k), all = t.k === "custom" ? 0 : byCat[t.k]?.length ?? 0; return (
            <Button variant="imported" size="imported" key={t.k} onClick={() => { setActive(t.k); setQ(""); }} 
              className={`group relative flex items-center gap-1.5 min-h-9 rounded-lg border px-2 py-1 text-right transition-all duration-200 hover:shadow-md ${active === t.k ? "border-accent bg-accent text-accent-foreground shadow" : "bg-card"}`}>
              <t.i className={`h-3.5 w-3.5 shrink-0 ${active === t.k ? "" : "text-primary"}`} />
              <span className="line-clamp-2 min-w-0 text-[11px] font-bold leading-tight">{t.t}</span>
              <span className="mr-auto shrink-0 text-[9px] opacity-70">{t.k === "custom" ? "حر" : all}</span>
              {n > 0 && <span className="absolute -top-1.5 left-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground animate-in zoom-in">{n}</span>}
            </Button>); })}
        </div>

        <div key={active} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-2 border-b bg-muted/40 p-2.5">
            <span className="font-bold">{TABLES.find((t) => t.k === active)?.t}</span>
            {active === "racks" && (["EVE", "HITHIUM"] as const).map((c) => (
              <Button variant="imported" size="imported" key={c} type="button" onClick={() => setCell(c)} className={`rounded-lg px-2.5 py-1 text-xs font-bold ${cell === c ? "bg-primary text-primary-foreground" : "bg-background border"}`}>خلايا {c}</Button>
            ))}
            {active !== "custom" && <label className="mr-auto flex min-w-0 max-w-[60%] items-center gap-1 rounded-lg border bg-background px-2"><Search className="h-4 w-4 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث..." className="w-full min-w-0 sm:w-36 bg-transparent py-1 text-sm outline-none" /></label>}
          </div>
          {active === "custom" ? (
            <div className="grid gap-2 p-3 sm:grid-cols-[1fr_110px_90px_auto]">
              <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="اسم الصنف أو الخدمة (مثل أجور التركيب)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
              <input value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} type="number" min={0} placeholder={`السعر ${CURS[cur].sym}`} className="rounded-lg border bg-background px-3 py-2 text-sm" />
              <input value={custom.unit} onChange={(e) => setCustom({ ...custom, unit: e.target.value })} placeholder="الوحدة" className="rounded-lg border bg-background px-3 py-2 text-sm" />
              <Button variant="imported" size="imported" onClick={addCustom} className="flex items-center justify-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><Plus className="h-4 w-4" />إضافة</Button>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full table-fixed text-sm">
                <thead className="sticky top-0 z-10 bg-card text-xs text-muted-foreground"><tr className="border-b"><th className="w-8 p-1 sm:w-10 sm:p-2" /><th className="p-1 text-right sm:p-2">الصنف</th><th className="w-[4.5rem] p-1 text-right sm:w-28 sm:p-2">السعر</th><th className="w-[4.25rem] p-1 text-right sm:w-36 sm:p-2">الكمية</th></tr></thead>
                <tbody>
                  {list.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">لا توجد أصناف</td></tr>}
                  {list.map((r) => { const l = lines[r.key]; const sp = specsOf(r); return (
                    <tr key={r.key} onClick={() => toggle(r)} className={`cursor-pointer border-b transition-colors ${l ? "bg-accent text-accent-foreground" : "hover:bg-muted/50"}`}>
                      <td className="p-1 sm:p-2"><span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-all ${l ? "border-accent-foreground/25 bg-accent-foreground text-accent scale-110" : "border-muted-foreground/40"}`}>{l && <Check className="h-3.5 w-3.5" />}</span></td>
                      <td className="min-w-0 break-words p-1 sm:p-2"><div className="font-semibold"><ItemName name={r.name} /></div>{sp.length > 0 && <div className={`line-clamp-1 text-[11px] ${l ? "text-accent-foreground/75" : "text-muted-foreground"}`}>{sp.slice(0, 3).join(" · ")}</div>}</td>
                      <td className={`p-1 font-bold sm:whitespace-nowrap sm:p-2 ${l ? "text-accent-foreground" : "text-primary"}`}>{r.price != null ? usd(Number(r.price)) : "-"}{r.unit && <span className={`text-[10px] font-normal ${l ? "text-accent-foreground/75" : "text-muted-foreground"}`}> / {r.unit}</span>}</td>
                      <td className="p-1 sm:p-2" onClick={(e) => l && e.stopPropagation()}>
                        {l && (
                          <div className="flex flex-col-reverse items-center gap-1 sm:flex-row animate-in fade-in zoom-in-95 duration-200">
                            <Button variant="imported" size="imported" onClick={() => setQty(r.key, l.qty - 1)} className="rounded-md bg-muted p-1 text-foreground"><Minus className="h-3.5 w-3.5" /></Button>
                            <input type="number" min={1} value={l.qty} onChange={(e) => setQty(r.key, Number(e.target.value))} autoFocus className="w-12 min-w-0 rounded-md border bg-background px-1 py-0.5 text-center text-sm font-bold text-foreground" />
                            <Button variant="imported" size="imported" onClick={() => setQty(r.key, l.qty + 1)} className="rounded-md bg-muted p-1 text-foreground"><Plus className="h-3.5 w-3.5" /></Button>
                          </div>)}
                      </td>
                    </tr>); })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <aside className="flex min-h-0 flex-col gap-1.5 rounded-xl border bg-card p-2 shadow-sm">
        <select value={custId ?? ""} onChange={(e) => pickCustomer(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-xs">
          <option value="">— العميل: جديد / بدون —</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name || c.phone} {c.name && !c.phone.startsWith("name:") ? `(${c.phone})` : ""}</option>)}
        </select>
        <div className="grid grid-cols-3 gap-1">
          <input value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} placeholder="الاسم" className="min-w-0 rounded-md border bg-background px-1.5 py-1 text-xs" />
          <input value={cust.city} onChange={(e) => setCust({ ...cust, city: e.target.value })} placeholder="المدينة" className="min-w-0 rounded-md border bg-background px-1.5 py-1 text-xs" />
          <input dir="ltr" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} placeholder="الهاتف" className="min-w-0 rounded-md border bg-background px-1.5 py-1 text-xs" />
        </div>
        {editNote && chosen.length > 0 && <p className="rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">تقدر تعدّل هذا العرض قبل الحفظ أو الإرسال — التعديل على هذه النسخة فقط، والمنظومة الجاهزة وقائمة الأصناف لا تتغير. لإضافة صنف اختره من الجداول.</p>}
        <h3 ref={chosenRef} className="flex items-center justify-between text-sm font-bold">الأصناف المختارة <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">{chosen.length}</span></h3>
        <ul className="min-h-40 flex-1 space-y-1 overflow-y-auto">
          {chosen.length === 0 && <li className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">اضغط على أي صنف من الجداول لإضافته</li>}
          {chosen.map((l) => (
            <li key={l.key} className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1 text-xs animate-in fade-in slide-in-from-left-2">
              <div className="min-w-0 flex-1"><div className="font-semibold"><ItemName name={l.name} />{l.auto && <span className="mr-1 rounded bg-primary/15 px-1 text-[9px] font-bold text-primary">تلقائي</span>}</div>{l.specs.length > 0 && <ul className="my-0.5 space-y-0.5 border-r-2 border-primary/40 pr-1.5 text-[10px] leading-snug text-muted-foreground">{l.specs.map((s, i) => { const k = s.indexOf(":"); return <li key={i}>{k > 0 && k < 60 ? <><b className="text-foreground">{s.slice(0, k + 1)}</b>{s.slice(k + 1)}</> : s}</li>; })}</ul>}<div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                <Button variant="imported" size="imported" type="button" aria-label="إنقاص" onClick={() => setQty(l.key, l.qty - 1)} className="rounded bg-card p-0.5"><Minus className="h-3 w-3" /></Button>
                <input type="number" min={1} value={l.qty} onChange={(e) => setQty(l.key, Number(e.target.value))} className="w-11 rounded border bg-background px-1 text-center font-bold" />
                <Button variant="imported" size="imported" type="button" aria-label="زيادة" onClick={() => setQty(l.key, l.qty + 1)} className="rounded bg-card p-0.5"><Plus className="h-3 w-3" /></Button>
                <span>×</span>
                <input type="number" min={0} step="0.01" value={Math.round(l.price * CUR.rate * 100) / 100} onChange={(e) => setPriceLocal(l.key, Number(e.target.value) / CUR.rate)} className="w-16 rounded border bg-background px-1 text-center" aria-label="السعر لهذا العرض" />
                <span>{CURS[cur].sym} {l.unit ? `/ ${l.unit}` : ""}</span>
                {catOfKey(l.key) && <Button variant="imported" size="imported" type="button" onClick={() => setSwapKey(swapKey === l.key ? null : l.key)} className="rounded border border-primary/40 px-1.5 font-semibold text-primary">تغيير</Button>}
              </div>
              {swapKey === l.key && (
                <div className="mt-1 max-h-40 space-y-0.5 overflow-y-auto rounded border bg-card p-1">
                  {(byCat[catOfKey(l.key) ?? ""] ?? []).filter((r) => r.key !== l.key).map((r) => (
                    <Button variant="imported" size="imported" key={r.key} type="button" onClick={() => { swapLine(l.key, r); setSwapKey(null); }} className="block w-full rounded px-1 py-0.5 text-right hover:bg-muted"><ItemName name={r.name} /> <b className="text-primary">{usd(Number(r.price ?? 0))}</b></Button>))}
                </div>)}
              </div>
              <b className="text-primary">{usd(l.qty * l.price)}</b>
              <Button variant="imported" size="imported" onClick={() => remove(l.key)} className="rounded p-0.5 text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5" /></Button>
            </li>))}
        </ul>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات على العرض (اختياري)" className="rounded-md border bg-background px-2 py-1 text-xs" />
        <div className="rounded-lg border bg-muted/30 p-2">
          <div className="mb-1.5 text-xs font-bold">مواصفات الأصناف في عرض السعر</div>
          <div className="grid grid-cols-2 gap-1" role="group" aria-label="إظهار مواصفات الأصناف">
            <Button variant="imported" size="imported" type="button" aria-pressed={showSpecs} onClick={() => setShowSpecs(true)} className={`rounded-md px-2 py-1.5 text-xs font-bold ${showSpecs ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}>مع المواصفات</Button>
            <Button variant="imported" size="imported" type="button" aria-pressed={!showSpecs} onClick={() => setShowSpecs(false)} className={`rounded-md px-2 py-1.5 text-xs font-bold ${!showSpecs ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}>أسماء الأصناف فقط</Button>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-ink px-3 py-1.5 text-ink-foreground">
          <span className="text-xs">الإجمالي</span><span className="text-base font-extrabold text-primary">{usd(total)}</span>
        </div>
        {msg && <p className="text-center text-xs font-semibold text-primary">{msg}</p>}
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="imported" size="imported" onClick={() => generate()} disabled={busy} className="flex items-center justify-center gap-1 rounded-md bg-primary py-1.5 text-xs font-bold text-primary-foreground shadow transition hover:opacity-90 disabled:opacity-50"><Printer className="h-3.5 w-3.5" />{busy && !share ? "جارٍ الإنشاء..." : "إنشاء عرض السعر"}</Button>
          <Button variant="imported" size="imported" onClick={() => (chosen.length ? setShare(true) : setMsg("اختر صنفا واحدا على الأقل"))} disabled={busy} className="flex items-center justify-center gap-1 rounded-md bg-ink py-1.5 text-xs font-bold text-ink-foreground transition hover:opacity-90 disabled:opacity-50"><Share2 className="h-3.5 w-3.5" />{busy && share ? "جارٍ الإرسال..." : "مشاركة مع عميل"}</Button>
        </div>
        {share && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" onClick={() => !busy && setShare(false)}>
            <div className="flex max-h-[80vh] w-full max-w-md flex-col gap-2 rounded-xl bg-card p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between"><b>إرسال عرض السعر PDF إلى</b><Button variant="imported" size="imported" onClick={() => setShare(false)}><X className="h-4 w-4" /></Button></div>
              <form onSubmit={(e) => { e.preventDefault(); void shareToPhone(); }} className="flex gap-1.5 rounded-lg border-2 border-primary/40 p-2">
                <div dir="ltr" className="flex min-w-0 flex-1 items-center rounded-md border bg-background"><span className="border-r px-2 text-sm font-bold text-muted-foreground">+967</span><input dir="ltr" value={sharePhone} onChange={(e) => setSharePhone(e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" maxLength={9} placeholder="7XXXXXXXX" aria-label="رقم واتساب" className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-hidden" /></div>
                <Button variant="imported" size="imported" type="submit" disabled={busy} className="rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground disabled:opacity-50">إرسال</Button>
              </form>
              <Button variant="imported" size="imported" type="button" disabled={busy} onClick={() => void openWhatsApp()} className="flex items-center justify-center gap-1.5 rounded-lg bg-primary py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">إرسال ملف PDF عبر واتساب (بدون قيود)</Button>
              <p className="text-center text-[11px] text-muted-foreground">أو اختر من المحادثات</p>
              <input value={shareQ} onChange={(e) => setShareQ(e.target.value)} placeholder="بحث بالاسم أو الرقم" className="rounded-lg border bg-background px-3 py-2 text-sm" />
              <div className="min-h-0 flex-1 overflow-y-auto">
                {customers.filter((c) => !shareQ || ((c.name ?? "") + c.phone).includes(shareQ)).map((c) => (
                  <Button variant="imported" size="imported" key={c.id} disabled={busy} onClick={() => doShare(c.id)} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-right text-sm hover:bg-muted disabled:opacity-50">
                    <span className="font-semibold">{c.name || "بدون اسم"}</span><span dir="ltr" className="text-xs text-muted-foreground">{c.phone.startsWith("name:") ? "" : "+" + c.phone}</span>
                  </Button>))}
              </div>
              {busy && <p className="text-center text-xs text-primary">جارٍ إنشاء الملف وإرساله...</p>}
            </div>
          </div>
        )}
        {preview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-2 animate-in fade-in" onClick={closePreview}>
            <div className="flex h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl animate-in zoom-in-95" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2 border-b p-2">
                <b className="flex-1 truncate text-sm">{preview.name}</b>
                <Button variant="imported" size="imported" onClick={download} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"><Download className="h-4 w-4" />حفظ PDF</Button>
                <Button variant="imported" size="imported" onClick={closePreview} className="rounded-md bg-muted px-3 py-1.5 text-xs font-bold">تعديل</Button>
                <Button variant="imported" size="imported" onClick={closePreview} aria-label="إغلاق" className="rounded-md p-1.5 hover:bg-muted"><X className="h-4 w-4" /></Button>
              </div>
              <iframe title="معاينة عرض السعر" srcDoc={preview.html} className="min-h-0 w-full flex-1 bg-background" />
              <div className="grid grid-cols-3 gap-2 border-t p-2">
                <Button variant="imported" size="imported" onClick={download} className="flex items-center justify-center gap-1 rounded-md bg-primary py-2 text-sm font-bold text-primary-foreground"><Download className="h-4 w-4" />حفظ PDF</Button>
                <Button variant="imported" size="imported" onClick={printIt} className="flex items-center justify-center gap-1 rounded-md bg-muted py-2 text-sm font-bold"><Printer className="h-4 w-4" />طباعة</Button>
                <Button variant="imported" size="imported" onClick={() => { setPreview(null); setShare(true); }} className="flex items-center justify-center gap-1 rounded-md bg-ink py-2 text-sm font-bold text-ink-foreground"><Share2 className="h-4 w-4" />إرسال</Button>
              </div>
            </div>
          </div>
        )}
        {generated && (
          <Button variant="imported" size="imported" onClick={doSave} disabled={busy} className="flex items-center justify-center gap-1 rounded-md border-2 border-primary py-1 text-xs font-bold text-primary transition hover:bg-primary/10 disabled:opacity-50 animate-in fade-in"><Save className="h-3.5 w-3.5" />{busy ? "جارٍ الحفظ..." : "حفظ عرض السعر"}</Button>
        )}
      </aside>
    </div>
  );
}
