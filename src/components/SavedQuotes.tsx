import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listQuotes, deleteQuote } from "@/lib/local-db";

export function SavedQuotes({ onOpen }: { onOpen: (id: string) => void }) {
  const { data: quotes = [], refetch } = useQuery({ queryKey: ["quotes"], queryFn: () => listQuotes() });
  const [q, setQ] = useState("");
  const shown = quotes.filter((x) => !q || `${x.quote_no} ${x.customer_name ?? ""} ${x.phone ?? ""} ${x.city ?? ""}`.includes(q));
  const del = async (id: string) => {
    if (!confirm("حذف عرض السعر هذا نهائياً؟")) return;
    await deleteQuote({ data: { id } }); void refetch();
  };
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">العروض المحفوظة</h2>
        <span className="text-xs text-muted-foreground">({quotes.length})</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالرقم أو اسم العميل أو الهاتف" className="ms-auto w-full rounded-md border bg-background px-2 py-1.5 text-sm sm:w-72" />
      </div>
      {!shown.length && <p className="py-10 text-center text-sm text-muted-foreground">لا توجد عروض محفوظة بعد. كل عرض سعر تنشئه يُحفظ هنا تلقائياً.</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((x) => (
          <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border bg-background p-3">
            <button type="button" onClick={() => onOpen(x.id)} className="min-w-0 text-right">
              <div className="truncate font-bold">{x.customer_name || "عميل بدون اسم"}</div>
              <div className="truncate text-xs text-muted-foreground" dir="ltr">{x.quote_no}</div>
              <div className="mt-1 text-xs text-muted-foreground">{x.items.length} صنف · {new Date(x.updated_at ?? x.created_at).toLocaleString("ar")}</div>
            </button>
            <div className="flex shrink-0 flex-col gap-1">
              <Button variant="imported" size="imported" onClick={() => onOpen(x.id)} className="flex items-center gap-1 rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground"><FolderOpen className="h-3.5 w-3.5" />فتح</Button>
              <Button variant="imported" size="imported" onClick={() => del(x.id)} aria-label="حذف" className="flex items-center justify-center rounded-lg bg-muted px-2 py-1 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
