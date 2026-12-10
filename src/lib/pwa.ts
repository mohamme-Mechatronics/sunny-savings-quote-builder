// The only place the offline service worker is registered. Never in dev, preview or iframes.
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;

function refused() {
  const h = window.location.hostname.toLowerCase();
  const label = h.split(".")[0] ?? "";
  const lovableHost = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((d) => h.endsWith(d));
  let inFrame = true;
  try { inFrame = window.self !== window.top; } catch { /* cross-origin frame */ }
  return (
    !import.meta.env.PROD || inFrame ||
    (lovableHost && (PREVIEW_LABEL.test(label) || /^project--[a-z0-9-]+-dev$/.test(label))) ||
    h === "lovableproject.com" || h.endsWith(".lovableproject.com") ||
    h === "lovableproject-dev.com" || h.endsWith(".lovableproject-dev.com") ||
    h === "beta.lovable.dev" || h.endsWith(".beta.lovable.dev") ||
    new URLSearchParams(window.location.search).has("sw") && new URLSearchParams(window.location.search).get("sw") === "off"
  );
}

export async function setupOffline() {
  if (!("serviceWorker" in navigator)) return;
  if (refused()) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.filter((r) => r.active?.scriptURL.endsWith("/sw.js") || r.installing?.scriptURL.endsWith("/sw.js") || r.waiting?.scriptURL.endsWith("/sw.js")).map((r) => r.unregister()));
    return;
  }
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const cache = await caches.open(`workbox-runtime-${reg.scope}`);
  if (!(await cache.match(location.pathname))) await cache.add(location.pathname);
  // Readiness must include the saved start page, not just an installed worker.
  if (!(await cache.match("/"))) await cache.add("/");
  try { await navigator.storage?.persist?.(); } catch { /* browser may decline */ }
  return true;
}
