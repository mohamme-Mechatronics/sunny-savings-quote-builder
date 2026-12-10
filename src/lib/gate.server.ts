import { useSession } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";

type GateSession = { unlocked?: boolean };

// Built per call: env is injected per request. SameSite=None keeps the cookie in the preview iframe.
function sessionConfig() {
  return {
    password: process.env["SESSION_SECRET"]!,
    name: "rafal-gate",
    maxAge: 60 * 60 * 24 * 90,
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" },
  };
}

export const gateSession = () => useSession<GateSession>(sessionConfig());

export function passwordMatches(input: string, expected: string) {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export async function requireUnlocked() {
  const s = await gateSession();
  if (!s.data.unlocked) throw new Error("LOCKED");
}

export async function db() {
  await requireUnlocked();
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}
