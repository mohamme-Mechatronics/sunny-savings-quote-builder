import { useEffect, useState } from "react";
import { Check, Download, WifiOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setupOffline } from "@/lib/pwa";

export function OfflineStatus() {
  const [status, setStatus] = useState<"preparing" | "ready" | "preview" | "error">("preparing");
  const [online, setOnline] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setStatus("preparing");
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    void setupOffline().then((ready) => {
      if (alive) setStatus(ready ? "ready" : "preview");
    }).catch(() => { if (alive) setStatus("error"); });
    return () => {
      alive = false;
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [attempt]);

  if (status === "preview" && online) return null;
  const Icon = !online ? WifiOff : status === "ready" ? Check : Download;
  const text = status === "ready"
    ? (online ? "محفوظ على الهاتف — جاهز دون إنترنت" : "دون إنترنت — النسخة محفوظة على الهاتف")
    : status === "error"
      ? "لم يكتمل حفظ البرنامج على الهاتف"
      : status === "preview" ? "دون إنترنت — نسخة المعاينة" : "جارٍ حفظ البرنامج على الهاتف…";
  return (
    <div role="status" className="flex items-center justify-center gap-2 border-b border-border bg-muted px-4 py-2 text-xs text-muted-foreground">
      <Icon className="h-4 w-4 shrink-0" />
      <span>{text}</span>
      {status === "error" && <Button variant="ghost" size="icon" aria-label="إعادة حفظ البرنامج" title="إعادة حفظ البرنامج" onClick={() => setAttempt((n) => n + 1)}><RefreshCw className="h-4 w-4" /></Button>}
    </div>
  );
}