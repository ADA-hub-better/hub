// Ascendance Hub: a family sends a video for a grading from the parent app (30 Dec 2026). Deploy with JWT checking off: families don't sign in,
// their app's own link is what lets them in. The database checks it's their child, in a grading coming up, that they haven't said no to photos,
// and how many are waiting (0082_grading.sql). This only hands out a one-off upload address for that one file, then checks that it arrived.
// Nothing here can open a video: only staff can, in the hub.
import { createClient } from "jsr:@supabase/supabase-js@2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, SORRY = { ok: false, error: "That didn't work. Please try again." };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const raw = req.method === "POST" ? await req.text() : ""; if (!raw || raw.length > 4000) return json(SORRY);
  let b: Record<string, unknown> = {}; try { b = JSON.parse(raw) ?? {}; } catch { return json(SORRY); }
  const token = String(b.token ?? ""), db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), files = db.storage.from("grading");
  if (b.act === "start" && UUID.test(String(b.entry))) {
    const { data: r, error } = await db.rpc("grading_family_start", { p_token: token, p_entry: b.entry, p_ext: String(b.ext ?? ""), p_seconds: Math.round(Number(b.seconds) || 0) || null, p_note: String(b.note ?? "") });
    if (error || !r) { console.log("start " + String(error?.message).slice(0, 120)); return json(SORRY); }
    if (r.old?.length) await files.remove(r.old); // uploads that never finished
    if (!r.ok) return json({ ok: false, error: r.error });
    const up = await files.createSignedUploadUrl(r.path);
    if (up.error) { console.log("address " + up.error.message.slice(0, 120)); await db.from("grading_videos").delete().eq("id", r.id); return json(SORRY); }
    return json({ ok: true, id: r.id, url: up.data.signedUrl });
  }
  if (b.act === "done" && UUID.test(String(b.id))) {
    const { data: v } = await db.from("grading_videos").select("path").eq("id", b.id).maybeSingle(); if (!v) return json(SORRY);
    const [dir, name] = v.path.split("/"), { data: there } = await files.list(dir, { search: name });
    if (!there?.some((x) => x.name === name)) return json({ ok: false, error: "The video didn't arrive. Please try again." });
    const { data: ok } = await db.rpc("grading_family_done", { p_token: token, p_id: b.id });
    return json(ok ? { ok: true } : SORRY);
  }
  return json(SORRY);
});
