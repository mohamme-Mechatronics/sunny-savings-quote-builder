import { Button } from "@/components/ui/button";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { QuoteBuilder } from "@/components/QuoteBuilder";
import { Catalog } from "@/components/Catalog";
import { SavedQuotes } from "@/components/SavedQuotes";
import { Customers } from "@/components/Customers";
import { BrandMark } from "@/components/BrandMark";
import { OfflineStatus } from "@/components/OfflineStatus";
import { PasswordGate } from "@/components/PasswordGate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "رافال للطاقة المتجددة — الأصناف وعروض الأسعار" },
      { name: "description", content: "كتالوج أصناف رافال للطاقة المتجددة وإنشاء عروض الأسعار." },
      { property: "og:title", content: "رافال للطاقة المتجددة — الأصناف وعروض الأسعار" },
      { property: "og:description", content: "كتالوج الأصناف وإنشاء عروض الأسعار من مكان واحد." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <PasswordGate><Dashboard /></PasswordGate>;
}

function Dashboard() {
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<"quote" | "catalog" | "saved" | "customers">("quote");
  const [openId, setOpenId] = useState<string | null>(null);
  const [newCust, setNewCust] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => { const d = localStorage.getItem("actes_dark") === "1"; setDark(d); document.documentElement.classList.toggle("dark", d); }, []);
  const toggleDark = () => { const d = !dark; setDark(d); localStorage.setItem("actes_dark", d ? "1" : "0"); document.documentElement.classList.toggle("dark", d); };
  const tabCls = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`;
  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="imported" size="imported" onClick={toggleDark} aria-label={dark ? "الوضع الفاتح" : "الوضع الليلي"} className="rounded-lg p-2 text-muted-foreground hover:bg-muted">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
          </div>
          <nav className="flex gap-1">
            <Button variant="imported" size="imported" className={tabCls(tab === "quote")} onClick={() => setTab("quote")}>عرض سعر</Button>
            <Button variant="imported" size="imported" className={tabCls(tab === "catalog")} onClick={() => setTab("catalog")}>الأصناف</Button>
            <Button variant="imported" size="imported" className={tabCls(tab === "saved")} onClick={() => setTab("saved")}>العروض المحفوظة</Button>
            <Button variant="imported" size="imported" className={tabCls(tab === "customers")} onClick={() => setTab("customers")}>العملاء</Button>
          </nav>
          <BrandMark className="h-6 shrink-0 md:h-7" />
        </div>
      </header>
      <OfflineStatus />
      <main className="mx-auto w-full max-w-7xl flex-1 overflow-x-hidden md:p-5">
        <div className="bg-card md:rounded-2xl md:border md:border-border md:shadow-sm">
          <div className={tab === "quote" ? "" : "hidden"}><QuoteBuilder key={newCust?.n ?? 0} initialCustomerId={newCust?.id ?? null} pw="local" openQuoteId={openId} onOpened={() => setOpenId(null)} /></div>
          {tab === "catalog" && <Catalog pw="local" />}
          {tab === "customers" && <Customers onNewQuote={(id) => { setNewCust({ id, n: Date.now() }); setTab("quote"); }} />}
          {tab === "saved" && <SavedQuotes onOpen={(id) => { setOpenId(id); setTab("quote"); }} />}
        </div>
      </main>
      <footer className="py-4 text-center text-xs text-muted-foreground">رافــــــــال للطاقة المتجددة · <span dir="ltr">RAFAL®</span></footer>
    </div>
  );
}
