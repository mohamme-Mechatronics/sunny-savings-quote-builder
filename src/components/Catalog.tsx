import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, FileText, Save, Pencil, X, Plus, Trash2, ChevronLeft, Zap } from "lucide-react";
import { listCatalog, saveCatalogItem, createCatalogItem, deleteCatalogItem } from "@/lib/local-db";
import { extraSectionsOf } from "@/lib/catalog-sections";
import { ItemName } from "@/components/ItemName";
import { AutoRulesDialog } from "@/components/AutoRulesDialog";
import { rulesOf, type CatItem } from "@/lib/auto-rules";

type Row = Awaited<ReturnType<typeof listCatalog>>[number];

function specsOf(r: Row): string[] {
  return Array.isArray(r.specs) ? (r.specs as unknown[]).map((s) => String(s)) : [];
}

function brandOf(r: Row): string {
  const t = (r.key + " " + r.name + " " + (r.label ?? "")).toUpperCase();
  if (/DEYE|دايا|دايما/.test(t)) return "Deye";
  if (/SOLIS|سوليس|سولار/.test(t)) return "Solis";
  if (/LIPOWER|LI POWER|ليو باور/.test(t)) return "Li Power";
  if (/HITHIUM|HEROEE|هيثيوم/.test(t)) return "Hithium";
  if (/PYLON|RV12|UF5000|FIDUS|بايلونتك/.test(t)) return "Pylontech";
  if (/SUNTECH|سنتك/.test(t)) return "Suntech";
  if (/^PUMP_FENDI/.test(r.key)) return "Fendi";
  return "";
}

// Display order of sections and brands inside them (UI only; DB categories unchanged).
const SECTIONS: [string, string][] = [["panels", "الألواح"], ["inverters", "الإنفرترات"], ["batteries", "البطاريات"], ["battery_controls", "كنترولات وحماية البطاريات"], ["cabinets", "الكبائن"], ["racks", "الراكات"], ["pumps", "الغطاسات"], ["dc_protection", "قواطع وحمايات DC"], ["ac_protection", "قواطع وحمايات AC ومفاتيح التحويل"], ["distribution_boxes", "طبالين وصناديق التوزيع والووتر بروف"]];
const BRAND_ORDER = ["Fendi", "Li Power", "Solis", "Deye", "Pylontech", "Hithium", "Suntech", ""];
function sectionOf(r: Row): string {
  const t = (r.key + " " + r.name).toUpperCase();
  if (/^CAB_|كبينة|112C|A300|L260/.test(t)) return "cabinets";
  if (r.kind === "item") {
    if (/^BAT_PYLON_M/.test(r.key)) return "batteries";
    if (/^(CTRL|KIT)_/.test(r.key)) return "battery_controls";
    if (/^RACK_/.test(r.key)) return "racks";
  }
  if (r.category === "racks" || /M1C|M5A|112S/.test(t)) return "racks";
  if (r.kind === "datasheet") {
    if (/INV|إنفرتر|انفرتر/.test(t)) return "inverters";
    if (/PV|PANEL|لوح|الواح|ألواح/.test(t)) return "panels";
    return "batteries";
  }
  return r.category;
}
const brandRank = (b: string) => { const i = BRAND_ORDER.indexOf(b); return i < 0 ? 99 : i; };

function Folder({ title, count, open, onToggle, level, children }: { title: string; count: number; open: boolean; onToggle: () => void; level: number; children: React.ReactNode }) {
  return (
    <div className={level ? "rounded-lg border bg-muted/40" : "rounded-xl border bg-card"}>
      <Button variant="imported" size="imported" onClick={onToggle} className={`flex w-full min-w-0 items-center gap-2 p-3 text-right ${level ? "text-sm font-semibold" : "font-bold text-primary"}`}>
        <ChevronLeft className={`h-4 w-4 shrink-0 transition-transform ${open ? "-rotate-90" : ""}`} />
        <span className="min-w-0 flex-1 break-words">{title}</span>
        <span className="shrink-0 rounded-full bg-muted px-2 text-xs text-muted-foreground">{count}</span>
      </Button>
      {open && <div className="space-y-2 px-2 pb-2">{children}</div>}
    </div>
  );
}

export function Catalog({ pw }: { pw: string }) {
  const list = listCatalog;
  const del = deleteCatalogItem;
  const { data: rows = [], refetch } = useQuery(({ queryKey: ["catalog"], queryFn: () => list({ data: { pw } }) }));
  const onDelete = async (r: Row) => {
    if (!window.confirm(`حذف "${r.name}" نهائياً؟`)) return;
    try { await del({ data: { pw, key: r.key } }); await refetch(); } catch (e) { alert((e as Error).message); }
  };
  const tab = "item" as "item" | "datasheet";
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [adding, setAdding] = useState(false);
  const [ruleKey, setRuleKey] = useState<string | null>(null);
  const ruleItem = ruleKey ? rows.find((r) => r.key === ruleKey) : null;
  const [openSet, setOpenSet] = useState<Set<string>>(new Set());
  const shown = rows.filter((r) => r.kind === tab && (r.name.includes(q) || r.key.includes(q)));
  const isOpen = (id: string) => !!q || openSet.has(id);
  const toggle = (id: string) => setOpenSet((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const others = [...new Set(shown.map(sectionOf))].filter((c) => !SECTIONS.some(([k]) => k === c));
  const groups: { id: string; title: string; rows: Row[] }[] = [
    ...SECTIONS.map(([id, title]) => ({ id, title, rows: shown.filter((r) => sectionOf(r) === id || extraSectionsOf(r.key).includes(id)) })),
    ...others.map((c) => ({ id: c, title: shown.find((r) => r.category === c)?.category_title ?? c, rows: shown.filter((r) => sectionOf(r) === c) })),
  ].filter((g) => g.rows.length || (g.id === "battery_controls" && !q));

  const card = (r: Row) => (
    <div key={r.key} className={`min-w-0 rounded-xl border bg-card p-3 ${r.active ? "" : "opacity-60"}`}>
      <p className="min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere]"><ItemName name={r.name} /></p>
      {(() => {
        const m = specsOf(r).join(" ").match(/(\d+)\s*خط دخول\s*(\d+)\s*خط خروج/);
        if (!m) return null;
        const n = Number(m[1]);
        const g = n === 2 ? "مجموعتان" : n <= 10 ? `${n} مجموعات` : `${n} مجموعة`;
        return <p className="mt-1 text-xs font-medium text-primary">عدد المجموعات: {g} ({m[1]} دخول / {m[2]} خروج)</p>;
      })()}
      <div className="mt-2 grid min-w-0 gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0 break-words text-muted-foreground [overflow-wrap:anywhere]">
          {r.kind === "item" && <span><bdi dir="ltr">${r.price == null ? "-" : r.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</bdi>{r.unit && <> / {r.unit}</>}</span>}
          {r.kind === "datasheet" && r.pdf_url && <a href={r.pdf_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary"><FileText className="h-3.5 w-3.5 shrink-0" /> فتح</a>}
          {!r.active && <span className="mr-1 text-xs">(موقوف)</span>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:flex">
          {r.kind === "item" && (
          <Button variant="imported" size="imported" onClick={() => setRuleKey(r.key)} className={`flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-md border px-2 py-1 text-xs sm:min-h-9 ${rulesOf(r).length ? "border-primary text-primary" : "text-muted-foreground"}`}>
            <Zap className="h-3.5 w-3.5 shrink-0" /> {rulesOf(r).length ? "تلقائي" : "القاعدة"}
          </Button>
          )}
          <Button variant="imported" size="imported" onClick={() => setEditing(r)} className="flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground sm:min-h-9">
            <Pencil className="h-3.5 w-3.5 shrink-0" /> تعديل
          </Button>
          <Button variant="imported" size="imported" onClick={() => onDelete(r)} aria-label="حذف" title="حذف الصنف" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-destructive text-destructive sm:h-9 sm:w-9">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="space-y-2 p-3">
        {tab === "item" && (
          <Button variant="imported" size="imported" onClick={() => setAdding(true)} className="flex w-full items-center justify-center gap-1 rounded-lg border-2 border-dashed border-primary py-2 text-sm font-semibold text-primary">
            <Plus className="h-4 w-4" /> إضافة صنف
          </Button>
        )}
        <div className="relative">
          <Search className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث عن صنف..." className="w-full rounded-lg border bg-card py-2 pl-3 pr-9 text-sm" />
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-6">
        {groups.map((g) => {
          const brands = ["panels", "inverters", "racks"].includes(g.id) ? [""] : [...new Set(g.rows.map(brandOf))].sort((a, b) => brandRank(a) - brandRank(b));
          const id = tab + ":" + g.id;
          return (
            <Folder key={id} title={g.title} count={g.rows.length} open={isOpen(id)} onToggle={() => toggle(id)} level={0}>
              {!g.rows.length && <p className="py-3 text-center text-xs text-muted-foreground">لا توجد أصناف</p>}
              {brands.length <= 1
                ? g.rows.map(card)
                : brands.map((b) => {
                    const br = g.rows.filter((r) => brandOf(r) === b);
                    const bid = id + ":" + b;
                    return (
                      <Folder key={bid} title={b || "أخرى"} count={br.length} open={isOpen(bid)} onToggle={() => toggle(bid)} level={1}>
                        {br.length ? br.map(card) : <p className="py-3 text-center text-xs text-muted-foreground">لا توجد أصناف</p>}
                      </Folder>
                    );
                  })}
            </Folder>
          );
        })}
        {tab === "item" && !shown.length && <p className="py-10 text-center text-sm text-muted-foreground">لا توجد أصناف</p>}
      </div>
      {editing && <EditCard key={editing.key} r={editing} pw={pw} onClose={() => setEditing(null)} onSaved={() => { refetch(); setEditing(null); }} />}
      {adding && <NewItemCard rows={rows} pw={pw} onClose={() => setAdding(false)} onSaved={async (key) => { setAdding(false); await refetch(); setRuleKey(key); }} />}
      {ruleItem && <AutoRulesDialog key={ruleItem.key} item={ruleItem as CatItem} items={rows as CatItem[]} pw={pw} onClose={() => setRuleKey(null)} onSaved={() => { refetch(); setRuleKey(null); }} />}
    </div>
  );
}

function EditCard({ r, pw, onClose, onSaved }: { r: Row; pw: string; onClose: () => void; onSaved: () => void }) {
  const save = saveCatalogItem;
  const [name, setName] = useState(r.name);
  const [price, setPrice] = useState(r.price == null ? "" : String(r.price));
  const [unit, setUnit] = useState(r.unit ?? "");
  const [pdf, setPdf] = useState(r.pdf_url ?? "");
  const [active, setActive] = useState(r.active);
  const [specs, setSpecs] = useState<string[]>(specsOf(r));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function submit() {
    setBusy(true); setMsg("");
    try {
      await save({ data: { pw, key: r.key, name, unit: unit || null, price: price === "" ? null : Number(price), pdf_url: pdf, active, specs: specs.map((s) => s.trim()).filter(Boolean) } });
      onSaved();
    } catch (e) { setMsg(e instanceof Error ? e.message : "خطأ"); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 sm:items-center" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl border bg-card sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b p-3">
          <Button variant="imported" size="imported" onClick={submit} disabled={busy} className="flex items-center gap-1 rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            <Save className="h-4 w-4" /> {busy ? "جارٍ الحفظ..." : "حفظ"}
          </Button>
          <span className="flex-1 truncate text-sm font-bold">تعديل الصنف</span>
          <Button variant="imported" size="imported" onClick={onClose} aria-label="إغلاق" className="rounded-md p-1 hover:bg-muted"><X className="h-5 w-5" /></Button>
        </div>
        {msg && <p className="px-3 pt-2 text-xs text-destructive">{msg}</p>}
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          <label className="block text-xs text-muted-foreground">اسم الصنف
            <textarea value={name} onChange={(e) => setName(e.target.value)} rows={3} className="mt-1 w-full rounded-md border bg-background p-2 text-sm text-foreground" />
          </label>
          {r.kind === "item" ? (
            <div className="flex gap-2">
              <label className="flex-1 text-xs text-muted-foreground">السعر $
                <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground" />
              </label>
              <label className="flex-1 text-xs text-muted-foreground">الوحدة
                <input value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground" />
              </label>
            </div>
          ) : (
            <label className="block text-xs text-muted-foreground"><FileText className="inline h-3.5 w-3.5" /> رابط PDF
              <input value={pdf} onChange={(e) => setPdf(e.target.value)} dir="ltr" className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-xs text-foreground" />
            </label>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> مفعّل</label>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">المواصفات</p>
            <div className="space-y-1.5">
              {specs.map((s, i) => (
                <div key={i} className="flex gap-1">
                  <textarea value={s} rows={Math.max(1, Math.ceil(s.length / 40))} onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? e.target.value : x)))} className="flex-1 resize-none rounded-md border bg-background p-1.5 text-sm" />
                  <Button variant="imported" size="imported" onClick={() => setSpecs(specs.filter((_, j) => j !== i))} aria-label="حذف" className="rounded-md p-1 text-destructive hover:bg-muted"><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
            <Button variant="imported" size="imported" onClick={() => setSpecs([...specs, ""])} className="mt-2 flex items-center gap-1 rounded-md border px-3 py-1 text-xs"><Plus className="h-3.5 w-3.5" /> إضافة سطر</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NewItemCard({ rows, pw, onClose, onSaved }: { rows: Row[]; pw: string; onClose: () => void; onSaved: (key: string) => void }) {
  const create = createCatalogItem;
  const cats = [...new Map<string, string>([
    ...rows.filter((r) => r.kind === "item").map((r): [string, string] => [r.category, r.category_title ?? r.category]),
    ["battery_controls", "كنترولات وحماية البطاريات"],
    ["racks", "راكات وكبائن التخزين"],
  ]).entries()];
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("حبة");
  const [cat, setCat] = useState(cats[0]?.[0] ?? "other");
  const [specs, setSpecs] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function submit() {
    if (!name.trim()) return setMsg("اكتب اسم الصنف");
    if (!(Number(price) >= 0) || price === "") return setMsg("اكتب السعر");
    setBusy(true); setMsg("");
    try {
      const r = await create({ data: { pw, name, price: Number(price), unit: unit.trim() || null, category: cat, category_title: cats.find(([k]) => k === cat)?.[1] ?? null, specs: specs.map((s) => s.trim()).filter(Boolean) } });
      onSaved(r.key);
    } catch (e) { setMsg(e instanceof Error ? e.message : "خطأ"); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 sm:items-center" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl border bg-card sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b p-3">
          <Button variant="imported" size="imported" onClick={submit} disabled={busy} className="flex items-center gap-1 rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"><Save className="h-4 w-4" /> {busy ? "جارٍ الحفظ..." : "حفظ"}</Button>
          <span className="flex-1 truncate text-sm font-bold">إضافة صنف جديد</span>
          <Button variant="imported" size="imported" onClick={onClose} aria-label="إغلاق" className="rounded-md p-1 hover:bg-muted"><X className="h-5 w-5" /></Button>
        </div>
        {msg && <p className="px-3 pt-2 text-xs text-destructive">{msg}</p>}
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          <label className="block text-xs text-muted-foreground">اسم الصنف
            <textarea value={name} onChange={(e) => setName(e.target.value)} rows={2} className="mt-1 w-full rounded-md border bg-background p-2 text-sm text-foreground" />
          </label>
          <div className="flex gap-2">
            <label className="flex-1 text-xs text-muted-foreground">السعر $
              <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground" />
            </label>
            <label className="flex-1 text-xs text-muted-foreground">الوحدة
              <input value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground" />
            </label>
          </div>
          <label className="block text-xs text-muted-foreground">الفئة
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground">
              {cats.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">المواصفات</p>
            <div className="space-y-1.5">
              {specs.map((s, i) => (
                <div key={i} className="flex gap-1">
                  <input value={s} onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? e.target.value : x)))} className="flex-1 rounded-md border bg-background p-1.5 text-sm" />
                  <Button variant="imported" size="imported" onClick={() => setSpecs(specs.filter((_, j) => j !== i))} aria-label="حذف" className="rounded-md p-1 text-destructive hover:bg-muted"><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
            <Button variant="imported" size="imported" onClick={() => setSpecs([...specs, ""])} className="mt-2 flex items-center gap-1 rounded-md border px-3 py-1 text-xs"><Plus className="h-3.5 w-3.5" /> إضافة سطر</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">بعد الحفظ تختار لأي عروض يُضاف هذا الصنف تلقائيًا.</p>
        </div>
      </div>
    </div>
  );
}
