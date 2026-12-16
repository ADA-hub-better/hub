// Ascendance Hub: bridge to GoHighLevel (LeadConnector). Reads contacts, and sends texts and emails the hub has prepared.
// The token lives only in the Supabase secret GHL_TOKEN. Callers must be signed-in staff; pulling contacts needs owner/admin.
// Automatic sending needs settings ghl.send_on, an approved flow set to Send, and 8am-8pm Sydney time.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = "https://services.leadconnectorhq.com", VERSION = "2021-07-28";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9) || null;

async function search(token: string, location: string, page: number, pageLimit: number): Promise<{ code: number; body: Row | null; text: string }> {
  const r = await fetch(BASE + "/contacts/search", {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, Version: VERSION, Accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ locationId: location, page, pageLimit, sort: [{ field: "dateAdded", direction: "desc" }] }),
  });
  const text = await r.text();
  let body: Row | null = null; try { body = JSON.parse(text); } catch { /* not json */ }
  return { code: r.status, body, text: text.slice(0, 200) };
}

async function ghlPost(token: string, path: string, body: unknown, version = "2021-04-15"): Promise<{ code: number; body: Row | null; text: string }> {
  const r = await fetch(BASE + path, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, Version: version, Accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let b: Row | null = null; try { b = JSON.parse(text); } catch { /* not json */ }
  return { code: r.status, body: b, text: text.slice(0, 200) };
}
// Australian numbers: 04xx xxx xxx -> +614xxxxxxxx
function e164(v: string) {
  const d = v.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (/^04\d{8}$/.test(d)) return "+61" + d.slice(1);
  if (/^614\d{8}$/.test(d)) return "+" + d;
  if (/^4\d{8}$/.test(d)) return "+61" + d;
  return "";
}
const EMOJI = /\p{Extended_Pictographic}/u;
const sydHour = () => Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Msg = { id: string; channel: string; to_name: string | null; to_addr: string | null; subject: string | null; body: string };
// Puts one message into GHL: finds or creates the contact, then sends. Returns GHL's message id, or throws a plain-English reason.
async function deliver(token: string, location: string, m: Msg): Promise<string> {
  if (!m.to_addr) throw new Error(m.channel === "sms" ? "No mobile on file." : "No email on file.");
  const [firstName, ...rest] = String(m.to_name ?? "").trim().split(/\s+/);
  const who: Row = { locationId: location, firstName: firstName || undefined, lastName: rest.join(" ") || undefined };
  if (m.channel === "sms") {
    if (EMOJI.test(m.body)) throw new Error("Texts can't contain emoji.");
    const ph = e164(m.to_addr); if (!ph) throw new Error("That mobile number doesn't look Australian: " + m.to_addr);
    who.phone = ph;
  } else who.email = m.to_addr;
  const c = await ghlPost(token, "/contacts/upsert", who, "2021-07-28");
  const cid = String(((c.body?.contact as Row | undefined)?.id) ?? "");
  if (c.code >= 300 || !cid) throw new Error(`GHL wouldn't find or create the contact (answer ${c.code}: ${c.text})`);
  const msg: Row = m.channel === "sms" ? { type: "SMS", contactId: cid, message: m.body }
    : { type: "Email", contactId: cid, subject: m.subject || "Ascendance Academy", html: esc(m.body).replace(/\n/g, "<br>"), message: m.body };
  const r = await ghlPost(token, "/conversations/messages", msg);
  if (r.code >= 300) throw new Error(`GHL didn't send it (answer ${r.code}: ${r.text})`);
  return String(r.body?.messageId ?? r.body?.emailMessageId ?? r.body?.id ?? "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: staff } = await user.rpc("is_staff");
  if (!staff) return json({ ok: false, error: "Staff only." }, 403);
  const { data: admin } = await user.rpc("is_admin");
  const body = (await req.json().catch(() => ({}))) as { act?: string; page?: number; started?: string; id?: string; family_id?: string; text?: string };
  const token = Deno.env.get("GHL_TOKEN") ?? "";
  if (!token) return json({ ok: false, connected: false, error: "No GHL token yet. Add GHL_TOKEN in Supabase: Edge Functions, Secrets." });
  const db = createClient(url, svc);
  const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
  const location = String(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | null)?.location_id || "");
  if (!location) return json({ ok: false, connected: false, error: "No GHL location ID yet. Add it in Settings, GHL." });

  if (body.act === "check" || !body.act) {
    const r = await search(token, location, 1, 1);
    if (r.code !== 200) return json({ ok: false, connected: false, error: `GHL did not accept the token for this location (answer ${r.code}: ${r.text}).` });
    return json({ ok: true, connected: true, contacts: Number(r.body?.total ?? 0) });
  }

  if (body.act === "pull") {
    if (!admin) return json({ ok: false, error: "Owner or admin only." }, 403);
    const started = body.started || new Date().toISOString(), t0 = Date.now();
    let page = Math.max(1, Number(body.page) || 1), got = 0, more = true;
    while (more && Date.now() - t0 < 45000) {
      const r = await search(token, location, page, 100);
      if (r.code !== 200 || !r.body) return json({ ok: false, error: `GHL answered ${r.code} while listing contacts: ${r.text}` });
      const list = (r.body.contacts as Row[] | undefined) ?? [];
      const rows = list.map((c) => ({
        id: String(c.id),
        name: String(c.contactName ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).trim() || null,
        phone: c.phone ? String(c.phone) : null, mobile9: last9(c.phone), email: c.email ? String(c.email) : null,
        tags: Array.isArray(c.tags) ? (c.tags as unknown[]).map(String) : [],
        source: c.source ? String(c.source) : null, added_at: c.dateAdded ? String(c.dateAdded) : null, pulled_at: started,
      }));
      if (rows.length) { const { error } = await db.from("ghl_contacts").upsert(rows); if (error) return json({ ok: false, error: error.message }); }
      got += rows.length; page++;
      more = list.length === 100 && page <= 100; // GHL search stops at 10,000 results
    }
    if (more) return json({ ok: true, more: true, page, started, got });
    await db.from("ghl_contacts").delete().lt("pulled_at", started);
    const { count } = await db.from("ghl_contacts").select("id", { count: "exact", head: true });
    await db.from("settings").upsert({ key: "ghl", value: { ...((set?.value as Row) ?? {}), location_id: location, last_pull: new Date().toISOString(), contacts: count ?? 0 } });
    return json({ ok: true, more: false, got, contacts: count ?? 0 });
  }

  // Sends one message and records the result on its outbox row (claimed first, so two devices can't send it twice).
  const sendRow = async (m: Msg, by: string | null) => {
    const { data: claimed } = await db.from("outbox").update({ status: "sent", sent_at: new Date().toISOString(), sent_by: by, error: null })
      .eq("id", m.id).in("status", ["queued", "failed"]).select("id");
    if (!claimed?.length) return { id: m.id, ok: false, error: "Already sent or skipped." };
    try {
      const gid = await deliver(token, location, m);
      await db.from("outbox").update({ ghl_id: gid || null }).eq("id", m.id);
      return { id: m.id, ok: true };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await db.from("outbox").update({ status: "failed", sent_at: null, error }).eq("id", m.id);
      return { id: m.id, ok: false, error };
    }
  };
  const cols = "id, channel, to_name, to_addr, subject, body, status, automation";
  const { data: me } = await user.rpc("my_staff_id");

  // Automatic: every queued message whose flow is set to Send and approved. Only with sending switched on, 8am to 8pm Sydney time.
  if (body.act === "send") {
    if (!(set?.value as Row | null)?.send_on) return json({ ok: true, sent: 0, note: "Sending through GHL is switched off." });
    const h = sydHour(); if (h < 8 || h >= 20) return json({ ok: true, sent: 0, note: "Outside 8am to 8pm, so nothing goes out until morning." });
    const { data: autos } = await db.from("automations").select("key, mode, approved_at");
    const ok = new Set((autos ?? []).filter((a) => a.mode === "send" && a.approved_at).map((a) => a.key));
    const { data: rows } = await db.from("outbox").select(cols).eq("status", "queued").order("created_at").limit(25);
    const out = [];
    for (const m of (rows ?? []) as (Msg & { automation: string | null })[]) if (m.automation && ok.has(m.automation)) out.push(await sendRow(m, null));
    return json({ ok: true, sent: out.filter((x) => x.ok).length, failed: out.filter((x) => !x.ok).length });
  }

  // A staff member presses "Send through GHL" on one ready or failed message.
  if (body.act === "send-one") {
    const { data: m } = await db.from("outbox").select(cols).eq("id", String(body.id ?? "")).maybeSingle();
    if (!m) return json({ ok: false, error: "Message not found." }, 404);
    const r = await sendRow(m as Msg, (me as string | null) ?? null);
    return json(r);
  }

  // A staff member writes a text to one family.
  if (body.act === "text") {
    const text = String(body.text ?? "").trim();
    if (!text) return json({ ok: false, error: "Write a message first." }, 400);
    if (text.length > 640) return json({ ok: false, error: "Keep texts under 640 characters." }, 400);
    const { data: f } = await db.from("families").select("id, parent_first, parent_last, mobile").eq("id", String(body.family_id ?? "")).maybeSingle();
    if (!f) return json({ ok: false, error: "Family not found." }, 404);
    const { data: row, error } = await db.from("outbox").insert({ family_id: f.id, channel: "sms", to_name: [f.parent_first, f.parent_last].filter(Boolean).join(" "), to_addr: f.mobile, body: text, status: "queued" }).select(cols).single();
    if (error || !row) return json({ ok: false, error: error?.message ?? "Could not save the message." });
    return json(await sendRow(row as Msg, (me as string | null) ?? null));
  }

  return json({ ok: false, error: "Unknown request." }, 400);
});
