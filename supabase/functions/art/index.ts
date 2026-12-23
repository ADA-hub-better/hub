// Ascendance Hub: hands out event photos (23 Dec 2026). The event-art folder is private, so this is the only way to a photo, and each
// visitor can load 300 an hour. Browsers keep a photo for a year, so a normal visitor loads each one once. "private" stops Cloudflare keeping
// a copy too: it would hand that out without this function counting it. Open to everyone: pages and emails use it.
import { createClient } from "jsr:@supabase/supabase-js@2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const no = (status: number, why: string, extra = {}) => new Response(why, { status, headers: { ...CORS, "Cache-Control": "no-store", ...extra } });
const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "GET") return no(405, "Photos only.");
  const m = new URL(req.url).pathname.match(/\/(ev\/[\w-]{1,80}\.(jpe?g|png|webp))$/); if (!m) return no(404, "No such photo.");
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, base = Deno.env.get("SUPABASE_URL")!;
  // Cloudflare, in front of Supabase, sets cf-connecting-ip itself. Without it, the last address in the list is the one a visitor can't make up.
  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "unknown";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(svc + "|" + new Date().toISOString().slice(0, 10) + "|" + ip));
  const visitor = [...new Uint8Array(h)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
  const { data: ok, error } = await createClient(base, svc).rpc("photo_claim", { p_visitor: visitor });
  if (error) { console.log("photo_claim " + error.message.slice(0, 120)); return no(503, "Try again soon."); } // can't count, so nothing goes out
  if (!ok) return no(429, "Too many photos for now. Try again in an hour.", { "Retry-After": "3600" });
  const r = await fetch(`${base}/storage/v1/object/event-art/${m[1]}`, { headers: { Authorization: "Bearer " + svc, apikey: svc } });
  if (!r.ok) { await r.body?.cancel(); return no(404, "No such photo."); }
  return new Response(r.body, { headers: { ...CORS, "Content-Type": TYPES[m[2]], "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
});
