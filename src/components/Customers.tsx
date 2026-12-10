import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FilePlus2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listCustomers, listQuotes, deleteCustomer } from "@/lib/local-db";

export function Customers({ onNewQuote }: { onNewQuote: (id: string) => void }) {
  const qc = useQueryClient();
  const { data: customers = [], refetch } = useQuery({ queryKey: ["quote-customers"], queryFn: () => listCustomers() });
  const { data: quotes = [] } = useQuery({ queryKey: ["quotes"], queryFn: () => listQuotes() });
  const [q, setQ] = useState("");
  const phone = (p: string) => (p.startsWith("name:") || p.startsWith("q-") ? "" : p);
  const shown = customers.filter((c) => !q || `${c.name ?? ""} ${c.phone} ${c.city ?? ""}`.includes(q));
  const del = async (id: string) => {
    if (!confirm("حذف هذا العميل من القائمة؟ عروضه المحفوظة تبقى.")) return;
    await deleteCustomer({ data: { id } }); void refetch(); void qc.invalidateQueries({ queryKey: ["quotes"] });
  };
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">العملاء</h2>
        <span className="text-xs text-muted-foreground">({customers.length})</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو الهاتف أو المدينة" className="ms-auto w-full rounded-md border bg-background px-2 py-1.5 text-sm sm:w-72" />
      </div>
      {!shown.length && <p className="py-10 text-center text-sm text-muted-foreground">لا يوجد عملاء بعد. كل عميل تدخل اسمه أو رقمه في عرض سعر يُحفظ هنا.</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border bg-background p-3">
            <div className="min-w-0">
              <div className="truncate font-bold">{c.name || "بدون اسم"}</div>
              {phone(c.phone) && <div className="truncate text-xs text-muted-foreground" dir="ltr">{phone(c.phone)}</div>}
              <div className="mt-1 text-xs text-muted-foreground">{c.city ? c.city + " · " : ""}{quotes.filter((x) => x.customer_id === c.id).length} عرض سعر</div>
            </div>
            <div className="flex shrink-0 flex-col gap-1">
              <Button variant="imported" size="imported" onClick={() => onNewQuote(c.id)} className="flex items-center gap-1 rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground"><FilePlus2 className="h-3.5 w-3.5" />عرض جديد</Button>
              <Button variant="imported" size="imported" onClick={() => del(c.id)} aria-label="حذف العميل" className="flex items-center justify-center rounded-lg bg-muted px-2 py-1 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
