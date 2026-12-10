import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/BrandMark";
import { isUnlocked, unlockApp } from "@/lib/shared.functions";

// The real protection is the server-side session; this flag only lets the app open offline after a past unlock.
const FLAG = "rafal:unlocked";

export function PasswordGate({ children }: { children: ReactNode }) {
  const check = useServerFn(isUnlocked);
  const unlock = useServerFn(unlockApp);
  const [state, setState] = useState<"checking" | "locked" | "open">("checking");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    check()
      .then((r) => { if (r.unlocked) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); setState(r.unlocked ? "open" : "locked"); })
      .catch(() => setState(localStorage.getItem(FLAG) === "1" ? "open" : "locked"));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await unlock({ data: { password: pw } });
      if (r.ok) { localStorage.setItem(FLAG, "1"); setState("open"); } else setErr("كلمة المرور غير صحيحة");
    } catch { setErr("تعذر الاتصال، تأكد من الإنترنت وحاول مرة أخرى"); }
    setBusy(false);
  };

  if (state === "open") return <>{children}</>;
  if (state === "checking") return <div dir="rtl" className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">جارٍ التحميل...</div>;
  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-background p-4">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border bg-card p-6 shadow-sm">
        <BrandMark className="mx-auto h-8" />
        <h1 className="flex items-center justify-center gap-2 text-lg font-bold"><Lock className="h-5 w-5 text-primary" />أدخل كلمة المرور</h1>
        <input type="password" aria-label="كلمة المرور" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-center" autoFocus />
        {err && <p className="text-center text-sm text-destructive">{err}</p>}
        <Button type="submit" disabled={busy || !pw}>{busy ? "جارٍ التحقق..." : "دخول"}</Button>
      </form>
    </div>
  );
}
