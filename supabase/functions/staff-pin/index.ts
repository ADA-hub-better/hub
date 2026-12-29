// Ascendance Hub: staff sign-in with a mobile and a PIN (29 Dec 2026, the way AMA OS does it).
//  - sign in (open to everyone): the database counts the try and checks the PIN (pin_try in 0048_staff_pins.sql). If it's right, this makes a
//    normal hub session for that person's own login. A wrong PIN, a mobile that isn't staff and someone with no PIN all get the same answer.
//  - text (signed-in staff who look after that person): makes a new "choose your PIN" link and texts it through GHL, within the daily limits.
// The PIN and the link are never logged or kept here.
import { createClient } from "jsr:@supabase/supabase-js@2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const plain = { auth: { persistSession: false, autoRefreshToken: false } };
const HUB = "https://hub.ascendance-online.com", TROUBLE = "Sign-in is having trouble. Try again, or use your email.";

async function signIn(req: Request, b: Row) {
  const db = createClient(url, svc, plain);
  // Cloudflare, in front of Supabase, sets cf-connecting-ip itself. Without it, the last address in the list is the one a visitor can't make up.
  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "unknown";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(svc + "|pin|" + new Date().toISOString().slice(0, 10) + "|" + ip));
  const visitor = [...new Uint8Array(h)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
  const { data: r, error } = await db.rpc("pin_try", { p_mobile: s(b.mobile).slice(0, 30), p_pin: s(b.pin).slice(0, 12), p_visitor: visitor });
  if (error || !r) { console.log("pin_try " + s(error?.message).slice(0, 120)); return json({ ok: false, error: TROUBLE }); }
  if (!r.ok) return json({ ok: false, error: r.error });
  // their own login: the one they already use, else the one with their email, else a new one (someone with no email gets one only the PIN can open)
  let email = s(r.email) || `staff-${r.staff}@pin.invalid`;
  if (r.user) { const u = await db.auth.admin.getUserById(s(r.user)); if (u.error || !u.data.user?.email) { console.log("pin user " + s(u.error?.message).slice(0, 120)); return json({ ok: false, error: TROUBLE }); } email = u.data.user.email; }
  else { const c = await db.auth.admin.createUser({ email, email_confirm: true }); if (c.error && !/already|exist/i.test(c.error.message)) { console.log("pin new login " + c.error.message.slice(0, 120)); return json({ ok: false, error: TROUBLE }); } }
  const link = () => db.auth.admin.generateLink({ type: "magiclink", email }); // only makes the code; nothing is emailed
  let g = await link();
  // a login someone else started with this email and never confirmed: its password stops working before we confirm it (that cancels the code too)
  if (g.data?.user && !g.data.user.email_confirmed_at) { const x = await db.auth.admin.updateUserById(g.data.user.id, { password: crypto.randomUUID() + "Aa1!" }); if (x.error) { console.log("pin reset " + x.error.message.slice(0, 120)); return json({ ok: false, error: TROUBLE }); } g = await link(); }
  const u = g.data?.user, th = g.data?.properties?.hashed_token;
  if (g.error || !u || !th) { console.log("pin link " + s(g.error?.message).slice(0, 120)); return json({ ok: false, error: TROUBLE }); }
  const { data: linked } = await db.rpc("pin_linked", { p_staff: r.staff, p_user: u.id });
  if (!linked) return json({ ok: false, error: TROUBLE });
  const v = await createClient(url, anon, plain).auth.verifyOtp({ token_hash: th, type: "magiclink" }), x = v.data?.session;
  if (v.error || !x) { console.log("pin session " + s(v.error?.message).slice(0, 120)); return json({ ok: false, error: TROUBLE }); }
  return json({ ok: true, session: { access_token: x.access_token, refresh_token: x.refresh_token } });
}

// ---------- texting the link ----------
async function ghl(method: string, path: string, version: string, body?: unknown) {
  const r = await fetch("https://services.leadconnectorhq.com" + path, { method, signal: AbortSignal.timeout(15000), body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: "Bearer " + Deno.env.get("GHL_TOKEN"), Version: version, Accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) } });
  return { code: r.status, body: await r.json().catch(() => ({})) as Row };
}
async function textLink(req: Request, b: Row) {
  const db = createClient(url, svc, plain), user = createClient(url, anon, { ...plain, global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  if (!(await user.rpc("is_staff")).data) return json({ ok: false, error: "Staff only." }, 403);
  const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle(), loc = s(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | undefined)?.location_id);
  if (!Deno.env.get("GHL_TOKEN") || !loc) return json({ ok: false, error: "Texting isn't set up yet. Copy the link and send it yourself." });
  const { data: t, error } = await user.rpc("pin_link", { p_staff: s(b.staff) }); // checks they look after this person
  if (error || !t) return json({ ok: false, error: error?.message ?? "Couldn't make a link." }, 403);
  const { data: who } = await db.from("staff").select("name, mobile").eq("id", s(b.staff)).single(), m9 = s(who?.mobile).replace(/\D/g, "").slice(-9), name = s(who?.name).trim();
  if (!/^4\d{8}$/.test(m9)) return json({ ok: false, error: "That isn't an Australian mobile, so it can't be texted. Copy the link and send it yourself." });
  const { data: me } = await user.rpc("my_staff_id"), { data: c } = await db.rpc("usage_claim", { p_kind: "text", p_staff: me, p_to: m9 });
  if (!c?.ok) return json({ ok: false, error: c?.error ?? "Couldn't check today's limit, so it wasn't sent. Try again." });
  let sent = false, maybe = false;
  try {
    const f = await ghl("GET", `/contacts/search/duplicate?locationId=${encodeURIComponent(loc)}&number=${encodeURIComponent("+61" + m9)}`, "2021-07-28");
    let id = s((f.body.contact as Row | undefined)?.id);
    if (!id && f.code < 300) { const [firstName, ...rest] = name.split(/\s+/), n = await ghl("POST", "/contacts/", "2021-07-28", { locationId: loc, source: "Ascendance Hub", phone: "+61" + m9, firstName, lastName: rest.join(" ") || undefined });
      id = s((n.body.contact as Row | undefined)?.id || (n.body.meta as Row | undefined)?.contactId); }
    if (id) { maybe = true; const r = await ghl("POST", "/conversations/messages", "2021-04-15", { type: "SMS", contactId: id, message: `Ascendance: Hi ${name.split(/\s+/)[0]}, choose your staff PIN for the hub here: ${HUB}/pin/#${t} The link works once and runs out in 3 days.` });
      sent = r.code < 300; maybe = r.code >= 500; }
  } catch (e) { console.log("pin text " + s((e as Error)?.name)); }
  await db.rpc("usage_done", { p_id: c.id, p_ok: sent || maybe }); // one that may have gone still counts
  return json(sent ? { ok: true } : { ok: false, error: "GHL didn't send it. Copy the link and send it yourself." });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);
  const b = await req.json().catch(() => ({})) as Row;
  try { return b.act === "text" ? await textLink(req, b) : await signIn(req, b); }
  catch (e) { console.log("staff-pin " + s((e as Error)?.name)); return json({ ok: false, error: TROUBLE }); }
});
