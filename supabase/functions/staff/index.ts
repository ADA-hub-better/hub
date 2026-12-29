// Ascendance Hub: gives a staff member the GHL course (the lesson videos). GHL opens it for contacts with COURSE_TAG.
// Looks first, adds the tag only if it's missing, then looks again. The name and email come from the staff list, never from the browser.
// Kept apart from the ghl function, which sends every text and email.
import { createClient } from "jsr:@supabase/supabase-js@2";
const COURSE_TAG = "ada staff full access", BASE = "https://services.leadconnectorhq.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? ""), first = (x: string) => x.toLowerCase().trim().split(/\s+/)[0] ?? "";
const mobile = (v: string) => { const m = v.replace(/\D/g, "").match(/^(?:61|0)?(4\d{8})$/); return m ? "+61" + m[1] : ""; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  if (!(await user.rpc("can_do", { p_do: "settings.staff", p_level: "write" })).data) return json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Permissions." }, 403);
  const token = Deno.env.get("GHL_TOKEN"), { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle(), loc = Deno.env.get("GHL_LOCATION_ID") || s(set?.value?.location_id);
  if (!token || !loc) return json({ ok: false, error: "GHL isn't connected. See Settings, GHL." });
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(BASE + path, { method, signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + token, Version: "2021-07-28", Accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let b: Row = {}; try { b = JSON.parse(text) ?? {}; } catch { /* not json */ }
    return { code: r.status, body: b, text: text.slice(0, 200) };
  };
  const ok = async (method: string, path: string, body?: unknown) => { const r = await call(method, path, body); if (r.code >= 300) throw new Error(`GHL answered ${r.code}: ${r.text}`); return r.body; };
  const find = async (k: string, v: string) => (await ok("GET", `/contacts/search/duplicate?locationId=${encodeURIComponent(loc)}&${k}=${encodeURIComponent(v)}`)).contact as Row | null;

  try {
    const { data: p } = await db.from("staff").select("name, email, mobile, active").eq("id", s((await req.json().catch(() => ({}))).id)).maybeSingle();
    if (!p) return json({ ok: false, error: "Staff member not found." }, 404);
    if (!p.active) return json({ ok: false, error: "They are turned off. Turn them on first." });
    const email = s(p.email).trim().toLowerCase(), [firstName, ...rest] = s(p.name).trim().split(/\s+/);
    if (!email) return json({ ok: false, error: "Add their email first. GHL opens the course by email." }); // someone who signs in with a mobile and PIN may have none
    let id = s((await find("email", email))?.id);
    if (!id && mobile(s(p.mobile))) { // their mobile's contact, only if it has no email and the same first name: it could be a family's
      const c = await find("number", mobile(s(p.mobile)));
      if (c?.id && !c.email && first(s(c.firstName)) === first(firstName)) { id = s(c.id); await ok("PUT", "/contacts/" + id, { email }); }
    }
    if (!id) {
      const r = await call("POST", "/contacts/", { locationId: loc, source: "Ascendance Hub", email, firstName, lastName: rest.join(" ") || undefined });
      id = s((r.body.contact as Row | undefined)?.id); if (r.code >= 300 || !id) throw new Error(`GHL wouldn't create the contact (answer ${r.code}: ${r.text})`);
    }
    const read = async () => { const t = ((await ok("GET", "/contacts/" + id)).contact as Row | undefined)?.tags; return Array.isArray(t) ? t.map(String) : []; }, has = (t: string[]) => t.some((x) => x.trim().toLowerCase() === COURSE_TAG);
    let tags = await read(); const had = has(tags);
    if (!had) { await ok("POST", `/contacts/${id}/tags`, { tags: [COURSE_TAG] }); tags = await read(); if (!has(tags)) throw new Error("GHL took the tag but isn't showing it. Check them in GHL."); }
    await db.from("ghl_contacts").upsert({ id, name: s(p.name), email, tags }, { onConflict: "id", ignoreDuplicates: true }); // new to the hub's copy
    await db.from("ghl_contacts").update({ tags }).eq("id", id);
    return json({ ok: true, had });
  } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : String(e) }); }
});
