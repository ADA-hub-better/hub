// Ascendance Hub: bridge to GoHighLevel (LeadConnector). Ported from AMA OS (Texts, Email, Family emails).
//  - Staff (signed in): check, pull contacts, send a prepared message, text or email a family, reply in the Inbox, family emails.
//  - The 2-minute timer (pg_cron, with the key in private.cron_key): copies new GHL conversations into the Inbox, sends approved
//    automatic messages (8am to 8pm Sydney), and works through family emails.
//  - Families' mail apps (no sign-in): the open pixel, link clicks and the unsubscribe page. These only act on the random token
//    that was in that family's own email.
//  - Marketing messages carry a way out (Reply STOP, or an unsubscribe link) and are checked against the opted-out lists as they go.
// The token lives only in the Supabase secret GHL_TOKEN. GHL still sends everything; nothing is sent from anywhere else.
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { shell, words } from "./brand.ts";
import { joinMail } from "./joinmail.ts";

const BASE = "https://services.leadconnectorhq.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9) || null;
const EMOJI = /\p{Extended_Pictographic}/u;
const sydHour = () => Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const HOME = "https://www.ascendanceacademy.com.au";

let TOKEN = "", LOC = "";
async function call(method: string, path: string, body?: unknown, version = "2021-04-15"): Promise<{ code: number; body: Row; text: string }> {
  const r = await fetch(BASE + path, {
    method, signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + TOKEN, Version: version, Accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let b: Row = {}; try { b = JSON.parse(text) ?? {}; } catch { /* not json */ }
  return { code: r.status, body: b, text: text.slice(0, 200) };
}
const qs = (q: Record<string, string | number | undefined>) => "?" + Object.entries(q).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => k + "=" + encodeURIComponent(String(v))).join("&");
async function get(path: string, q: Record<string, string | number | undefined> = {}, version = "2021-04-15") {
  const r = await call("GET", path + qs(q), undefined, version);
  if (r.code >= 300) throw new Error(`GHL ${r.code} on ${path}: ${r.text}`);
  return r.body;
}

// ---------- texts: the same clean-up as AMA OS ----------
/** Plain quotes and dashes, no emoji, single spaces (texts cost more and can break with fancy characters). */
function smsClean(t: string) {
  return t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2013\u2014\u2212]/g, "-").replace(/\u2026/g, "...")
    .replace(/[\u00A0\u2007\u202F]/g, " ").replace(/\p{Extended_Pictographic}|\u200D|\uFE0F/gu, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}
/** Australian numbers: 04xx xxx xxx -> +614xxxxxxxx */
function e164(v: string) {
  const d = v.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (/^04\d{8}$/.test(d)) return "+61" + d.slice(1);
  if (/^614\d{8}$/.test(d)) return "+" + d;
  if (/^4\d{8}$/.test(d)) return "+61" + d;
  return "";
}
const firstOf = (x: string) => x.toLowerCase().trim().split(/\s+/)[0] ?? "";

// ---------- contacts: find before create, and never rename someone (AMA OS learnt this the hard way) ----------
async function dup(q: { number?: string; email?: string }): Promise<Row | null> {
  const r = await call("GET", "/contacts/search/duplicate" + qs({ locationId: LOC, ...q }), undefined, "2021-07-28");
  return r.code < 300 ? ((r.body.contact as Row) ?? null) : null;
}
async function createContact(who: Row): Promise<string> {
  const r = await call("POST", "/contacts/", { locationId: LOC, source: "Ascendance Hub", ...who }, "2021-07-28");
  const id = s((r.body.contact as Row | undefined)?.id);
  if (r.code < 300 && id) return id;
  // GHL says it already exists (a duplicate rule): use the one it names
  const meta = (r.body.meta as Row | undefined) ?? {};
  if (meta.contactId) return s(meta.contactId);
  throw new Error(`GHL wouldn't create the contact (answer ${r.code}: ${r.text})`);
}
/** The GHL contact for a mobile: the one already on it, else a new one with this name. */
async function contactForPhone(phone: string, name: string): Promise<string> {
  const ph = e164(phone); if (!ph) throw new Error("That mobile number doesn't look Australian: " + phone);
  const c = await dup({ number: ph }); if (c?.id) return s(c.id);
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return await createContact({ phone: ph, firstName: firstName || undefined, lastName: rest.join(" ") || undefined });
}
/** The GHL contact for an email. The phone's contact only if it already has this email (or none, then the email goes on it). */
async function contactForEmail(email: string, name: string, phone?: string): Promise<string> {
  const em = email.trim().toLowerCase();
  if (phone && e164(phone)) {
    const c = await dup({ number: e164(phone) });
    if (c?.id) {
      const ce = s(c.email).toLowerCase();
      if (ce === em) return s(c.id);
      if (!ce && (!s(c.firstName) || firstOf(s(c.firstName)) === firstOf(name))) {
        await call("PUT", "/contacts/" + s(c.id), { email: em }, "2021-07-28"); return s(c.id);
      }
    }
  }
  const c = await dup({ email: em }); if (c?.id) return s(c.id);
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return await createContact({ email: em, firstName: firstName || undefined, lastName: rest.join(" ") || undefined });
}
/** GHL's answer when it didn't take a message. A 5xx may still have gone out, so that one still counts towards the daily limit. */
class NotSent extends Error { maybe: boolean; constructor(r: { code: number; text: string }) { super(`GHL didn't send it (answer ${r.code}: ${r.text})`); this.maybe = r.code >= 500; } }
// ---------- daily limits (0042_limits.sql): every text and single email is claimed before it goes ----------
type Claim = { ok: boolean; id?: number; error?: string };
async function claimUse(db: SupabaseClient, kind: "text" | "email", by: string | null, auto: boolean, to: string | null = null): Promise<Claim> {
  const { data, error } = await db.rpc("usage_claim", { p_kind: kind, p_staff: by, p_auto: auto, p_to: to });
  return error || !data ? { ok: false, error: "Couldn't check today's limit, so it wasn't sent. Try again." } : data as Claim;
}
/** Sends one claimed message, and gives the claim back if it definitely didn't go. */
async function counted<T>(db: SupabaseClient, c: Claim, send: () => Promise<T>): Promise<T> {
  if (!c.ok) throw new Error(c.error);
  try { const r = await send(); await db.rpc("usage_done", { p_id: c.id, p_ok: true }); return r; }
  catch (e) {
    const maybe = e instanceof NotSent ? e.maybe : e instanceof TypeError || (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError";
    await db.rpc("usage_done", { p_id: c.id, p_ok: maybe }); throw e;
  }
}
const LONG = "Keep texts under 640 characters."; // longer ones cost more: every 153 characters is charged as another text
async function sendSms(contactId: string, text: string): Promise<string> {
  if (text.length > 640 + STOP_LINE.length + 1) throw new Error(LONG);
  const r = await call("POST", "/conversations/messages", { type: "SMS", contactId, message: text });
  if (r.code >= 300) throw new NotSent(r);
  return s(r.body.messageId ?? r.body.id);
}
async function sendEmail(contactId: string, subject: string, html: string, text: string, replyTo?: string): Promise<string> {
  const body: Row = { type: "Email", contactId, subject, html, message: text };
  if (replyTo) body.replyMessageId = replyTo;
  let r = await call("POST", "/conversations/messages", body);
  if (r.code >= 300 && replyTo) { delete body.replyMessageId; r = await call("POST", "/conversations/messages", body); }
  if (r.code >= 300) throw new NotSent(r);
  return s(r.body.emailMessageId ?? r.body.messageId ?? r.body.id);
}

// ---------- the Inbox sync (from AMA OS textsSync) ----------
const AUTO_SRC = /workflow|campaign|bulk|automation|trigger|drip|sequence/i;
function chanOf(type: string) {
  const u = type.toUpperCase();
  if (/COMMENT|ACTIVITY|REVIEW/.test(u)) return "";
  if (/EMAIL/.test(u) || u === "3") return "email";
  if (/CALL/.test(u) || u === "1") return "call";
  if (/INSTAGRAM|(^|_)IG($|_)/.test(u)) return "ig";
  if (/FACEBOOK|MESSENGER|(^|_)FB($|_)/.test(u)) return "fb";
  if (/SMS|MMS/.test(u) || u === "2") return "sms";
  return "";
}
const stripHtml = (h: string) => h.replace(/<(style|script|head)\b[\s\S]*?<\/\1>|<div style="display:none[\s\S]*?<\/div>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
  .replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\n{3,}/g, "\n\n").trim();
/** An email reply without the quoted email underneath it. */
const unquote = (t: string) => t.split(/\n(?:On .{5,200}wrote:|-{2,} ?Original Message|From: .+\nSent: )/)[0].replace(/(\n>.*)+$/, "").trim();

async function setting(db: SupabaseClient, key: string): Promise<Row> { const { data } = await db.from("settings").select("value").eq("key", key).maybeSingle(); return (data?.value as Row) ?? {}; }
async function putSetting(db: SupabaseClient, key: string, value: Row) { await db.from("settings").upsert({ key, value }); }

async function ghlUsers(db: SupabaseClient): Promise<Record<string, string>> {
  const c = await setting(db, "ghl_users");
  if (c.at && Date.now() - Number(c.at) < 12 * 3600e3) return (c.users as Record<string, string>) ?? {};
  const o: Record<string, string> = {};
  try { const j = await get("/users/", { locationId: LOC }); for (const u of ((j.users ?? []) as Row[])) o[s(u.id)] = s(u.name || [u.firstName, u.lastName].filter(Boolean).join(" ")); } catch { /* names stay blank */ }
  await putSetting(db, "ghl_users", { at: Date.now(), users: o }); return o;
}
async function convPage(after?: number) {
  const j = await get("/conversations/search", { locationId: LOC, limit: 100, sort: "desc", sortBy: "last_message_date", startAfterDate: after });
  return ((j.conversations ?? []) as Row[]);
}
async function saveConvs(db: SupabaseClient, list: Row[]) {
  const rows = list.filter((c) => c.id).map((c) => ({
    id: s(c.id), contact_id: s(c.contactId), name: s(c.fullName || c.contactName || c.email || c.phone).slice(0, 120), phone: s(c.phone),
    mobile9: last9(c.phone), email: c.email ? s(c.email).toLowerCase() : null, unread: Number(c.unreadCount) || 0,
    conv_at: c.lastMessageDate ? new Date(Number(c.lastMessageDate) || s(c.lastMessageDate)).toISOString() : null, updated_at: new Date().toISOString(),
  }));
  if (!rows.length) return;
  // keep the hub's own state (done, handler, seen); only GHL's fields change
  const { data: had } = await db.from("msg_threads").select("id, name, phone, email").in("id", rows.map((r) => r.id));
  const H = Object.fromEntries((had ?? []).map((h) => [h.id, h]));
  for (const r of rows) { const h = H[r.id]; if (h) { if (!r.name) r.name = h.name; if (!r.phone) { r.phone = h.phone; r.mobile9 = last9(h.phone); } if (!r.email) r.email = h.email; } }
  const { error } = await db.from("msg_threads").upsert(rows, { onConflict: "id", ignoreDuplicates: false });
  if (error) throw new Error(error.message);
}
/** One conversation's messages from GHL: all of them the first time, after that only until a message already here. */
async function readConv(db: SupabaseClient, id: string, full: boolean, U: Record<string, string>) {
  let last = "", pages = 0, added = 0;
  while (pages < (full ? 20 : 3)) {
    const j = await get("/conversations/" + id + "/messages", { limit: 100, lastMessageId: last || undefined });
    const M = (j.messages ?? {}) as Row, list = (Array.isArray(M) ? M : (M.messages ?? [])) as Row[]; pages++;
    if (!list.length) break;
    const rows: Row[] = [];
    for (const m of list) {
      const t = s(m.messageType || m.type), ch = chanOf(t); if (!ch) continue;
      const dir = /in/i.test(s(m.direction)) ? "in" : "out", src = s(m.source), uid = s(m.userId);
      const em = ((m.meta as Row | undefined)?.email ?? {}) as Row, ids = (em.messageIds as string[] | undefined) ?? [];
      let body = s(m.body);
      if (ch === "call") { const cm = ((m.meta as Row | undefined)?.call ?? {}) as Row; const d = Math.round(Number(cm.duration) || 0);
        body = `${dir === "in" ? "Incoming" : "Outgoing"} call${cm.status ? ", " + s(cm.status) : ""}${d ? `, ${Math.floor(d / 60)}m ${d % 60}s` : ""}`; }
      if (ch === "email") body = unquote(stripHtml(body));
      rows.push({ id: s(m.id), conv_id: id, dir, channel: ch, body: body.slice(0, 6000), at: new Date(s(m.dateAdded) || Date.now()).toISOString(), status: s(m.status),
        source: src, auto: dir === "out" && (AUTO_SRC.test(src) || !uid), user_id: uid, by_name: uid ? (U[uid] ?? "") : "",
        email_id: ch === "email" ? s(ids[ids.length - 1] || "") || null : null, needs_body: ch === "email" && !body && ids.length > 0 });
    }
    let known = 0;
    if (rows.length) {
      const { data: had } = await db.from("msg_messages").select("id, body, subject, needs_body").in("id", rows.map((r) => r.id));
      const H = Object.fromEntries((had ?? []).map((h) => [h.id, h]));
      for (const r of rows) { const h = H[s(r.id)]; if (h) { known++; if (!r.body && h.body) { r.body = h.body; r.needs_body = h.needs_body; } r.subject = h.subject; } else added++; }
      const { error } = await db.from("msg_messages").upsert(rows); if (error) throw new Error(error.message);
    }
    if (!full && known) break;
    const nx = M.nextPage; last = s(M.lastMessageId || list[list.length - 1]?.id); if (!nx || !last) break;
  }
  await db.rpc("msg_thread_refresh", { p_id: id });
  return added;
}
/** Email bodies and subjects, which GHL keeps apart from the conversation. */
async function emailBodies(db: SupabaseClient, until: number) {
  const { data } = await db.from("msg_messages").select("id, conv_id, email_id").eq("needs_body", true).order("at", { ascending: false }).limit(40);
  const touched = new Set<string>();
  for (const m of data ?? []) {
    if (Date.now() > until) break;
    try {
      const j = await get("/conversations/messages/email/" + s(m.email_id));
      const e = ((j.emailMessage ?? j) as Row);
      await db.from("msg_messages").update({ body: unquote(stripHtml(s(e.body))).slice(0, 6000), subject: s(e.subject).slice(0, 300) || null, needs_body: false }).eq("id", m.id);
    } catch { await db.from("msg_messages").update({ needs_body: false }).eq("id", m.id); }
    touched.add(s(m.conv_id));
  }
  for (const id of touched) await db.rpc("msg_thread_refresh", { p_id: id });
}
async function inboxSync(db: SupabaseClient, budgetMs: number) {
  const T0 = Date.now(), left = () => budgetMs - (Date.now() - T0), out: Row = { convs: 0, read: 0, added: 0 };
  const U = await ghlUsers(db), st = await setting(db, "ghl_sync");
  // 1. the newest conversations, until one that hasn't changed
  const head = Number(st.head ?? 0); let after: number | undefined, top = 0;
  for (let p = 0; p < 5 && left() > budgetMs * 0.6; p++) {
    const list = await convPage(after); if (!list.length) break; await saveConvs(db, list); out.convs = Number(out.convs) + list.length;
    const dates = list.map((c) => Number(c.lastMessageDate) || 0); top = Math.max(top, ...dates);
    if (Math.min(...dates) <= head) break; after = Math.min(...dates);
  }
  if (top) st.head = Math.max(top, head);
  // 2. the history: older conversation pages, until GHL has no more
  if (!st.hist_done) { let cur = Number(st.hist_after ?? 0) || undefined;
    for (let p = 0; p < 4 && left() > budgetMs * 0.5; p++) { const list = await convPage(cur); if (!list.length) { st.hist_done = true; break; }
      await saveConvs(db, list); out.convs = Number(out.convs) + list.length; cur = Math.min(...list.map((c) => Number(c.lastMessageDate) || 0)); st.hist_after = cur; } }
  // 3. messages for the conversations that changed (newest first), then the ones never read
  const { data: todo } = await db.rpc("msg_due", { p_limit: 400 });
  const due = (todo ?? []) as { id: string; full_done: boolean; total: number }[];
  for (let i = 0; i < due.length && left() > 8000; i += 8) {
    const r = await Promise.all(due.slice(i, i + 8).map((t) => readConv(db, s(t.id), !t.full_done, U).catch((e) => { console.log("inbox read " + String(e).slice(0, 160)); return -1; })));
    out.read = Number(out.read) + r.filter((x) => x >= 0).length; out.added = Number(out.added) + r.filter((x) => x > 0).reduce((a, b) => a + b, 0);
  }
  if (left() > 5000) await emailBodies(db, T0 + budgetMs - 3000);
  out.left = Math.max(0, (due[0]?.total ?? 0) - Number(out.read));
  await putSetting(db, "ghl_sync", { ...st, last: new Date().toISOString(), ...out, ms: Date.now() - T0 });
  return out;
}

// ---------- family emails (from AMA OS fammail) ----------
function personalise(html: string, first: string, token: string, fnUrl: string, unsubUrl: string, test: boolean) {
  let i = -1;
  let h = html.replace(/\{\{\s*first\s*\}\}/g, esc(first || "there"));
  const unsubHref = test ? "#" : `${unsubUrl}?t=${token}`;
  const had = /\{\{\s*unsubscribe\s*\}\}/.test(h);
  h = h.replace(/\{\{\s*unsubscribe\s*\}\}/g, unsubHref);
  if (!test) h = h.replace(/href="(https?:[^"]+)"/g, (all, u) => { i++; return u.startsWith(unsubUrl) ? all : `href="${fnUrl}?k=c&t=${token}&l=${i}"`; });
  const foot = had ? "" : `<p style="text-align:center;font:12px Arial,sans-serif;color:#8a8494;margin:18px 0">You are getting this because your family is part of Ascendance Academy. <a href="${unsubHref}" style="color:#8a8494">Unsubscribe from these emails</a></p>`;
  const pixel = test ? "" : `<img src="${fnUrl}?k=o&t=${token}" width="1" height="1" alt="" style="display:block;border:0">`;
  return /<\/body>/i.test(h) ? h.replace(/<\/body>/i, foot + pixel + "</body>") : h + foot + pixel;
}
async function mailTick(db: SupabaseClient, budgetMs: number, fnUrl: string, unsubUrl: string) {
  const T0 = Date.now(), out = { sent: 0, failed: 0 };
  // start any scheduled email whose time has come
  await db.from("mail_jobs").update({ status: "sending", started_at: new Date().toISOString() }).eq("status", "scheduled").lte("send_at", new Date().toISOString());
  const { data: jobs } = await db.from("mail_jobs").select("id, subject, html").eq("status", "sending").order("send_at");
  const cap = Math.min(1000, Number((await setting(db, "ghl")).mail_daily_cap ?? 1000) || 0); // a lower number in settings works, a higher one doesn't
  const { count: today } = await db.from("mail_items").select("id", { count: "exact", head: true }).eq("status", "sent").gte("sent_at", new Date(Date.now() - 864e5).toISOString());
  let room = Math.max(0, cap - (today ?? 0));
  for (const j of jobs ?? []) {
    while (room > 0 && Date.now() - T0 < budgetMs) {
      const { data: items } = await db.from("mail_items").select("id, email, first, token, family_id").eq("job", j.id).eq("status", "pending").order("id").limit(10);
      if (!items?.length) { await db.from("mail_jobs").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", j.id).eq("status", "sending"); break; }
      const { data: stop } = await db.from("mail_jobs").select("status").eq("id", j.id).single(); if (stop?.status !== "sending") break;
      for (const it of items) {
        if (room <= 0 || Date.now() - T0 > budgetMs) break;
        const { data: claimed } = await db.from("mail_items").update({ status: "sending" }).eq("id", it.id).eq("status", "pending").select("id");
        if (!claimed?.length) continue;
        const { data: sup, error: supErr } = await db.rpc("opted_out", { p_channel: "email", p_addr: s(it.email) });
        if (supErr) { await db.from("mail_items").update({ status: "pending" }).eq("id", it.id); return out; } // can't check who opted out, so nothing goes; the next run tries again
        if (sup) { await db.from("mail_items").update({ status: "skipped", error: "Unsubscribed" }).eq("id", it.id); continue; }
        try {
          let phone = "", name = s(it.first);
          if (it.family_id) { const { data: f } = await db.from("families").select("parent_first, parent_last, mobile").eq("id", it.family_id).maybeSingle(); if (f) { phone = s(f.mobile); name = `${s(f.parent_first)} ${s(f.parent_last)}`; } }
          const cid = await contactForEmail(s(it.email), name, phone);
          const html = personalise(s(j.html), s(it.first), s(it.token), fnUrl, unsubUrl, false);
          await sendEmail(cid, s(j.subject).replace(/\{\{\s*first\s*\}\}/g, s(it.first) || "there"), html, stripHtml(html) + `\n\nUnsubscribe: ${unsubUrl}?t=${s(it.token)}`);
          await db.from("mail_items").update({ status: "sent", sent_at: new Date().toISOString(), error: null }).eq("id", it.id); out.sent++; room--;
        } catch (e) {
          await db.from("mail_items").update({ status: "failed", error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }).eq("id", it.id); out.failed++;
        }
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  return out;
}

// ---------- free trials and class passes in the GHL calendar (0057_ghl_calendar.sql and 0061_ghl_calendar_programs.sql say what is due) ----------
type Due = { key: string; act: "add" | "move" | "cancel" | "remove"; start_at: string; end_at: string | null; class_id: string; cal: string | null; kind: string; cls: string; child: string; parent_first: string; parent_last: string | null; mobile: string; email: string | null; family_id: string | null; event_id: string | null; contact_id: string | null; tries: number; when_text: string };
function sydIso(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "longOffset" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${s(p.timeZoneName).replace("GMT", "") || "+00:00"}`;
}
/** GHL's calendars that are switched on, by name. */
async function calendarList() {
  const r = await call("GET", "/calendars/" + qs({ locationId: LOC }));
  return { code: r.code, list: ((r.body.calendars ?? []) as Row[]).filter((c) => c.isActive !== false).map((c) => ({ id: s(c.id), name: s(c.name) })).sort((a, b) => a.name.localeCompare(b.name)) };
}
/** Who a calendar's bookings belong to: its main team member. GHL refuses a booking on a team calendar without one. */
async function calendarMember(cal: string): Promise<string | undefined> {
  const team = (((await get("/calendars/" + encodeURIComponent(cal))).calendar as Row | undefined)?.teamMembers ?? []) as Row[];
  return s((team.find((m) => m.isPrimary) ?? team[0])?.userId) || undefined;
}
async function calendarTick(db: SupabaseClient) {
  const kept = await setting(db, "ghl_cals"); // a copy of the names, twice a day, to check each program's calendar is still there
  if (Date.now() - Number(kept.at ?? 0) > 12 * 3600e3) { const c = await calendarList(); await putSetting(db, "ghl_cals", { at: Date.now(), code: c.code, list: c.code === 200 ? c.list : kept.list ?? [] }); }
  const out = { booked: 0, changed: 0, failed: 0 }, EV = "/calendars/events/appointments", { data, error } = await db.rpc("ghl_cal_due"); if (error) throw new Error(error.message);
  for (const d of (data ?? []) as Due[]) {
    const what = d.kind === "one" ? "free trial" : "class pass", title = `${s(d.child)} - ${s(d.cls)} (${what})`;
    const { error: e1 } = await db.rpc("ghl_cal_try", { p_key: d.key }); if (e1) throw new Error(e1.message); // not counted, so not tried
    const done = async (state: "on" | "off" | "new", event: string | null, contact: string | null) => { const { error } = await db.rpc("ghl_cal_done", { p_key: d.key, p_state: state, p_event: event, p_contact: contact, p_start: d.start_at, p_class: d.class_id }); if (error) throw new Error(error.message); };
    try {
      if (d.act === "add") {
        const ph = e164(s(d.mobile)); if (!ph) throw new Error("That mobile number doesn't look Australian.");
        const c = await dup({ number: ph }) ?? (d.email ? await dup({ email: d.email }) : null);
        const cid = c?.id ? s(c.id) : await createContact({ phone: ph, email: d.email || undefined, firstName: s(d.parent_first) || undefined, lastName: s(d.parent_last) || undefined });
        // an earlier try may have gone in without GHL's answer reaching us: use that one instead of booking twice
        let id = "";
        if (d.tries) { const had = await get(`/contacts/${cid}/appointments`, {}, "2021-07-28"); id = s(((had.events ?? []) as Row[]).find((x) => s(x.calendarId) === d.cal && s(x.title) === title && !x.deleted && !/cancel/i.test(s(x.appointmentStatus)))?.id); }
        if (!id) { // the hub has already checked the class has room, so GHL's own opening hours don't decide. toNotify false: GHL sends the family nothing
          const r = await call("POST", EV, { calendarId: d.cal, assignedUserId: await calendarMember(s(d.cal)), locationId: LOC, contactId: cid, startTime: sydIso(new Date(d.start_at)), endTime: sydIso(new Date(s(d.end_at))), title, appointmentStatus: "confirmed", ignoreDateRange: true, ignoreFreeSlotValidation: true, toNotify: false });
          id = s(r.body.id ?? (r.body.appointment as Row | undefined)?.id); if (r.code >= 300 || !id) throw new Error(`GHL ${r.code}: ${r.text}`);
        }
        await done("on", id, cid); out.booked++;
      } else {
        const id = encodeURIComponent(s(d.event_id)), r = d.act === "remove" ? await call("DELETE", "/calendars/events/" + id)
          : await call("PUT", `${EV}/${id}`, d.act === "cancel" ? { appointmentStatus: "cancelled", toNotify: false } : { ...(d.act === "move" && d.cal ? { calendarId: d.cal, assignedUserId: await calendarMember(d.cal) } : {}), startTime: sydIso(new Date(d.start_at)), endTime: sydIso(new Date(s(d.end_at))), title, appointmentStatus: "confirmed", ignoreDateRange: true, ignoreFreeSlotValidation: true, toNotify: false });
        if (r.code === 404) await done(d.act === "move" ? "new" : "off", d.act === "move" ? null : d.event_id, d.contact_id); // someone deleted it in GHL: a changed booking goes in again
        else if (r.code >= 300) throw new Error(`GHL ${r.code}: ${r.text}`);
        else await done(d.act === "move" ? "on" : "off", d.event_id, d.contact_id);
        out.changed++;
      }
    } catch (e) {
      out.failed++; const why = (e instanceof Error ? e.message : String(e)).slice(0, 160), verb = d.act === "add" ? "Add to" : d.act === "move" ? "Change in" : "Cancel in";
      await db.rpc("ghl_cal_failed", { p_key: d.key, p_error: why, p_todo: `${verb} the GHL calendar by hand: ${d.child ? s(d.child) + "'s " : ""}${what}, ${s(d.cls)}, ${d.when_text}. ${why}`, p_family: d.family_id });
    }
  }
  return out;
}

// ---------- automatic messages the hub prepared (the Automations flows) ----------
type Msg = { id: string; channel: string; to_name: string | null; to_addr: string | null; subject: string | null; body: string; family_id?: string | null; automation?: string | null; unsub_token?: string | null };
const STOP_LINE = "Reply STOP to opt out";
async function isMarketing(db: SupabaseClient, m: Msg) { // when in doubt, yes: a message that can't be looked up gets the way out too
  if (!m.automation) return false;
  const { data } = await db.from("automations").select("marketing, audience").eq("key", m.automation).maybeSingle();
  return !data || (data.audience === "family" && data.marketing !== false);
}
async function deliver(db: SupabaseClient, m: Msg, marketing: boolean, unsubUrl: string, nice = ""): Promise<string> {
  if (!m.to_addr) throw new Error(m.channel === "sms" ? "No mobile on file." : "No email on file.");
  const name = s(m.to_name);
  if (m.channel === "sms") {
    if (EMOJI.test(m.body)) throw new Error("Texts can't contain emoji.");
    const text = smsClean(m.body);
    return await sendSms(await contactForPhone(m.to_addr, name), marketing && !/reply stop/i.test(text) ? text + "\n" + STOP_LINE : text);
  }
  let phone = "";
  if (m.family_id) { const { data: f } = await db.from("families").select("mobile").eq("id", m.family_id).maybeSingle(); phone = s(f?.mobile); }
  if (marketing && !m.unsub_token) throw new Error("This email has no unsubscribe link, so it wasn't sent.");
  const link = marketing ? `${unsubUrl}?t=${m.unsub_token}` : "";
  const html = nice && !link ? nice : shell(words(m.body), await setting(db, "studio"), { foot: link ? `<br>You are getting this because your family has been to Ascendance Academy.<br><a href="${link}" style="color:#6b6380">Unsubscribe from these emails</a>` : "" });
  return await sendEmail(await contactForEmail(m.to_addr, name, phone), m.subject || "Ascendance Academy", html, m.body + (link ? "\n\nUnsubscribe: " + link : ""));
}
async function sendRow(db: SupabaseClient, m: Msg, by: string | null, unsubUrl: string, auto = false, nice = "") {
  const marketing = await isMarketing(db, m);
  if (marketing) { // checked again as it goes: they may have opted out since it was prepared
    const { data: out, error } = await db.rpc("opted_out", { p_channel: m.channel, p_addr: m.to_addr ?? "" });
    if (error) return { id: m.id, ok: false, error: "Couldn't check the opted-out list, so it wasn't sent. Try again." };
    if (out) { await db.from("outbox").update({ status: "skipped", error: "They unsubscribed." }).eq("id", m.id).in("status", ["queued", "failed"]); return { id: m.id, ok: false, error: "They unsubscribed, so it wasn't sent." }; }
  }
  const use = await claimUse(db, m.channel === "sms" ? "text" : "email", by, auto, m.channel === "sms" ? last9(m.to_addr) : null);
  if (!use.ok) { // an automatic one is marked not sent, for staff to look at: sent tomorrow, "your class is today" would be wrong
    if (auto) await db.from("outbox").update({ status: "failed", error: use.error }).eq("id", m.id).eq("status", "queued");
    return { id: m.id, ok: false, limit: true, error: use.error };
  }
  const { data: claimed } = await db.from("outbox").update({ status: "sent", sent_at: new Date().toISOString(), sent_by: by, error: null })
    .eq("id", m.id).in("status", ["queued", "failed"]).select("id");
  if (!claimed?.length) { await db.rpc("usage_done", { p_id: use.id, p_ok: false }); return { id: m.id, ok: false, error: "Already sent or skipped." }; }
  try {
    const gid = await counted(db, use, () => deliver(db, m, marketing, unsubUrl, nice));
    await db.from("outbox").update({ ghl_id: gid || null }).eq("id", m.id);
    return { id: m.id, ok: true };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.from("outbox").update({ status: "failed", sent_at: null, error }).eq("id", m.id);
    return { id: m.id, ok: false, error };
  }
}
const OUTCOLS = "id, channel, to_name, to_addr, subject, body, status, automation, family_id, unsub_token";
async function autoSend(db: SupabaseClient, ghlSet: Row, unsubUrl: string) {
  if (!ghlSet.send_on) return { sent: 0, note: "Sending through GHL is switched off." };
  const h = sydHour(); if (h < 8 || h >= 20) return { sent: 0, note: "Outside 8am to 8pm." };
  const { data: autos } = await db.from("automations").select("key, mode, approved_at");
  const ok = new Set((autos ?? []).filter((a) => a.mode === "send" && a.approved_at).map((a) => a.key));
  const { data: rows } = await db.from("outbox").select(OUTCOLS).eq("status", "queued").order("created_at").limit(25);
  const out = [];
  for (const m of (rows ?? []) as (Msg & { automation: string | null })[]) if (m.automation && ok.has(m.automation)) out.push(await sendRow(db, m, null, unsubUrl, true));
  return { sent: out.filter((x) => x.ok).length, failed: out.filter((x) => !x.ok).length };
}

// ---------- the owner's daily email (7am Sydney, once a day, when switched on in Settings) ----------
const sydDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
const dayAdd = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
async function dailyBuild(db: SupabaseClient, studio: Row, hubBase: string) {
  const t = sydDate(), y = dayAdd(t, -1), dw = (new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7;
  const off = (d: string) => { const u = new Date(d + "T00:00:00Z"); const w = new Date(u.toLocaleString("en-US", { timeZone: "Australia/Sydney" })); const z = new Date(u.toLocaleString("en-US", { timeZone: "UTC" })); return w.getTime() - z.getTime(); };
  const yS = new Date(new Date(y + "T00:00:00Z").getTime() - off(y)).toISOString(), tS = new Date(new Date(t + "T00:00:00Z").getTime() - off(t)).toISOString();
  const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const c = (tb: string) => db.from(tb).select("id", { count: "exact", head: true });
  const [att, away, passes, joined, cancels, holds, incY, fams] = await Promise.all([
    n(c("attendance").eq("date", y).neq("status", "absent")), n(c("attendance").eq("date", y).eq("status", "absent")),
    n(c("trials").gte("created_at", yS).lt("created_at", tS)), n(c("memberships").gte("created_at", yS).lt("created_at", tS)),
    n(c("cancellations").gte("created_at", yS).lt("created_at", tS)), n(c("holds").gte("created_at", yS).lt("created_at", tS)),
    n(c("incidents").gte("created_at", yS).lt("created_at", tS)), n(c("families").gte("created_at", yS).lt("created_at", tS))]);
  const [reply, web, due, failed, unsigned, incOpen, accepted, reChanges, partyEnq, students] = await Promise.all([
    n(c("msg_threads").eq("status", "open").eq("last_in", true)), n(c("pass_requests").eq("status", "new")),
    n(c("tasks").eq("done", false).lte("due", t)), n(c("outbox").eq("status", "failed")),
    n(c("sign_requests").eq("status", "open").lt("created_at", new Date(Date.now() - 2 * 864e5).toISOString())), n(c("incidents").eq("status", "open")),
    n(c("waitlist").eq("status", "accepted")), n(c("reenrol").in("status", ["changes", "leaving"]).gte("responded_at", yS)),
    n(c("parties").eq("status", "enquiry")), n(c("students").in("status", ["active", "hold", "cancelling"]))]);
  const { data: prods } = await db.from("products").select("name, size, stock, low_at").eq("active", true);
  const low = ((prods ?? []) as Row[]).filter((p) => Number(p.stock) <= Number(p.low_at));
  const { data: cls } = await db.from("classes").select("name, start_time").eq("active", true).eq("day", dw).order("start_time");
  const { data: parties } = await db.from("parties").select("child_name, child_age, date, start_time, guests").eq("status", "booked").gte("date", t).lte("date", dayAdd(t, 7)).order("date");
  const { data: evs } = await db.from("events").select("name, date").neq("status", "done").gte("date", t).lte("date", dayAdd(t, 14)).order("date");
  const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const tm = (x: unknown) => { const [h, m] = s(x).split(":").map(Number); return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h >= 12 ? "pm" : "am"); };
  const need: [number, string, string][] = ([[reply, "replies waiting in the Inbox", "#/inbox"], [web, "new class pass bookings from the website", "#/passes"], [due, "to-dos due", "#/today"], [failed, "messages that failed to send", "#/messages"],
    [unsigned, "forms not signed after 2 days", "#/memberships"], [incOpen, "open incidents", "#/incidents"], [accepted, "waitlist spots accepted: enrol them", "#/timetable"], [reChanges, "re-enrolment changes or leavers since yesterday", "#/reenrol"],
    [partyEnq, "party enquiries to follow up", "#/parties"], [low.length, "shop items running low", "#/shop"]] as [number, string, string][]).filter((x) => x[0] > 0);
  const row = (a: string, b: string) => `<tr><td style="padding:6px 0;color:#4f4563">${a}</td><td style="padding:6px 0;text-align:right;font-weight:700">${b}</td></tr>`;
  const sec = (h: string, inner: string) => `<h2 style="font-size:17px;margin:24px 0 8px;color:#742083">${h}</h2>${inner}`;
  const html = shell(`<div style="font-size:14px;color:#6b6380">Daily summary</div><h1 style="font-size:24px;margin:4px 0 0">${fmt(t)}</h1>
    ${sec(need.length ? "Needs you today" : "All clear", need.length ? `<table style="width:100%;border-collapse:collapse;font-size:15px">${need.map(([k, l, h]) => `<tr><td style="padding:7px 0"><a href="${hubBase}/${h}" style="color:#1f1830;text-decoration:none"><b style="display:inline-block;min-width:34px;color:#b8323a">${k}</b>${l}</a></td></tr>`).join("")}</table>` : '<p style="margin:0;color:#4f4563">Nothing is waiting. Enjoy the day!</p>')}
    ${sec("Yesterday", `<table style="width:100%;border-collapse:collapse;font-size:15px">${row("Students in class", String(att))}${row("Marked away (make-up owed)", String(away))}${row("New families", String(fams))}${row("Class passes booked", String(passes))}${row("New memberships", String(joined))}${row("Holds", String(holds))}${row("Cancellations", String(cancels))}${incY ? row("Incidents", String(incY)) : ""}</table>`)}
    ${sec("Today", `<p style="margin:0 0 6px;font-size:15px">${(cls ?? []).length ? `${(cls ?? []).length} classes, from ${tm((cls as Row[])[0].start_time)}` : "No classes today"} · ${students} students training</p>
      ${(parties ?? []).length ? `<p style="margin:0;font-size:15px"><b>Parties this week:</b> ${(parties as Row[]).map((p) => `${esc(s(p.child_name) || "Party")}${p.child_age ? " (" + p.child_age + ")" : ""} ${fmt(s(p.date))}${p.start_time ? " " + tm(p.start_time) : ""}`).join(", ")}</p>` : ""}
      ${(evs ?? []).length ? `<p style="margin:6px 0 0;font-size:15px"><b>Coming up:</b> ${(evs as Row[]).map((e) => `${esc(s(e.name))} ${fmt(s(e.date))}`).join(", ")}</p>` : ""}
      ${low.length ? `<p style="margin:6px 0 0;font-size:15px"><b>Low stock:</b> ${low.map((p) => `${esc(s(p.name))}${p.size ? " " + esc(s(p.size)) : ""} (${p.stock})`).join(", ")}</p>` : ""}`)}
    <p style="margin:26px 0 0"><a href="${hubBase}/#/today" style="background:#d11a68;color:#fff;text-decoration:none;padding:13px 22px;border-radius:12px;font-weight:700;display:inline-block">Open the hub</a></p>
    <p style="font-size:12px;color:#7d7391;margin:18px 0 0">Sent by the Ascendance Hub every morning at 7am. Turn it off in Settings, Studio.</p>`, studio);
  const text = `${fmt(t)}\n\n${need.length ? "Needs you today:\n" + need.map(([k, l]) => `- ${k} ${l}`).join("\n") : "All clear."}\n\nYesterday: ${att} in class, ${passes} class passes booked, ${joined} new memberships, ${cancels} cancellations.\n\n${hubBase}`;
  return { html, text, subject: `${need.length ? need.reduce((a, x) => a + x[0], 0) + " things need you" : "All clear"} · ${fmt(t)}` };
}
async function dailyTo(db: SupabaseClient, studio: Row): Promise<{ email: string; name: string }[]> {
  const extra = s(studio.daily_to).split(/[,;\s]+/).filter((e) => /@/.test(e)).map((email) => ({ email: email.toLowerCase(), name: "" }));
  if (extra.length) return extra;
  const { data } = await db.from("staff").select("name, email").eq("role", "owner").eq("active", true);
  return ((data ?? []) as Row[]).filter((x) => /@/.test(s(x.email))).map((x) => ({ email: s(x.email).toLowerCase(), name: s(x.name) }));
}
async function dailySend(db: SupabaseClient, studio: Row, hubBase: string, by: string | null = null) {
  const to = await dailyTo(db, studio); if (!to.length) throw new Error("No owner email to send to. Add one in Settings, Studio.");
  const m = await dailyBuild(db, studio, hubBase);
  for (const p of to) await counted(db, await claimUse(db, "email", by, !by), async () => sendEmail(await contactForEmail(p.email, p.name), m.subject, m.html, m.text));
  return { sent: to.length };
}
async function dailyTick(db: SupabaseClient, studio: Row, ghlSet: Row, hubBase: string) {
  if (!studio.daily_email || !ghlSet.send_on) return { note: "off" };
  if (sydHour() < 7) return { note: "before 7am" };
  const t = sydDate(), st = await setting(db, "daily_state");
  if (st.sent === t) return { note: "already sent" };
  await putSetting(db, "daily_state", { sent: t, at: new Date().toISOString() }); // mark first so a slow GHL never sends it twice
  try { return await dailySend(db, studio, hubBase); } catch (e) { await putSetting(db, "daily_state", { sent: t, error: String(e).slice(0, 200) }); return { error: String(e).slice(0, 200) }; }
}

// ---------- tracking and unsubscribe (no sign-in) ----------
async function track(db: SupabaseClient, token: string, kind: "open" | "click", link: number) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const { data: it } = await db.from("mail_items").select("id, job, opened_at, clicked_at").eq("token", token).maybeSingle();
  if (!it) return null;
  const now = new Date().toISOString(), patch: Row = {};
  if (!it.opened_at) patch.opened_at = now; // a click means it was opened, even with images off
  if (kind === "click" && !it.clicked_at) patch.clicked_at = now;
  if (Object.keys(patch).length) await db.from("mail_items").update(patch).eq("id", it.id);
  await db.from("mail_events").insert({ job: it.job, item: it.id, kind, link: kind === "click" ? link : null });
  if (kind !== "click") return null;
  const { data: j } = await db.from("mail_jobs").select("links").eq("id", it.job).maybeSingle();
  const to = ((j?.links as string[] | undefined) ?? [])[link];
  return to && /^https?:\/\//.test(to) ? to : null;
}
async function unsubscribe(db: SupabaseClient, token: string, op: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return { ok: false, error: "This link isn't complete. Reply to the email and we'll take you off the list." };
  let { data: it } = await db.from("mail_items").select("id, job, email, family_id").eq("token", token).maybeSingle() as { data: Row | null };
  if (!it) { // an automatic email (the Automations flows)
    const { data: o } = await db.from("outbox").select("to_addr, family_id").eq("unsub_token", token).maybeSingle();
    if (o?.to_addr) it = { id: null, job: null, email: o.to_addr, family_id: o.family_id };
  }
  if (!it) return { ok: false, error: "We couldn't find that email. Reply to it and we'll take you off the list." };
  const email = s(it.email).trim().toLowerCase(), [u, d] = email.split("@"), masked = (u[0] ?? "") + "*".repeat(Math.max(2, u.length - 1)) + "@" + d;
  if (op === "unsub") {
    const { error } = await db.from("mail_suppress").upsert({ email, family_id: it.family_id, why: "Unsubscribe link", job: it.job, by: null }); if (error) throw new Error(error.message);
    if (it.id) await db.from("mail_events").insert({ job: it.job, item: it.id, kind: "unsub" });
  } else if (op === "undo") {
    await db.from("mail_suppress").delete().eq("email", email);
    if (it.id) await db.from("mail_events").insert({ job: it.job, item: it.id, kind: "resub" });
  }
  const { data: sup } = await db.from("mail_suppress").select("email").eq("email", email).maybeSingle();
  return { ok: true, email: masked, unsubscribed: !!sup };
}

// ---------- the requests ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, svc), u = new URL(req.url);
  const fnUrl = url + "/functions/v1/ghl";
  const ghlSet = await setting(db, "ghl"), studio = await setting(db, "studio");
  const hubBase = s(ghlSet.hub_url || "https://hub.ascendance-online.com").replace(/\/$/, ""), unsubUrl = hubBase + "/unsub/";

  // a family's mail app: the open pixel and link clicks
  if (req.method === "GET") {
    const k = u.searchParams.get("k"), t = u.searchParams.get("t") ?? "";
    if (k === "o") { await track(db, t, "open", 0).catch(() => null); return new Response(GIF, { headers: { "content-type": "image/gif", "cache-control": "no-store, max-age=0" } }); }
    if (k === "c") { const to = await track(db, t, "click", Number(u.searchParams.get("l") ?? -1)).catch(() => null); return new Response(null, { status: 302, headers: { location: to ?? HOME, "cache-control": "no-store" } }); }
    return new Response(null, { status: 302, headers: { location: HOME } });
  }
  const body = (await req.json().catch(() => ({}))) as Row;

  // the unsubscribe page (site/unsub/)
  if (body.op) {
    try { return json(await unsubscribe(db, s(body.t), ["look", "unsub", "undo"].includes(s(body.op)) ? s(body.op) : "look")); }
    catch (e) { console.log("unsub " + String(e).slice(0, 160)); return json({ ok: false, error: "Something went wrong. Reply to the email and we'll take you off the list." }); }
  }

  TOKEN = Deno.env.get("GHL_TOKEN") ?? "";
  LOC = s(Deno.env.get("GHL_LOCATION_ID") || ghlSet.location_id);

  // the 2-minute timer
  if (body.cron) {
    const { data: okKey } = await db.rpc("cron_ok", { p: s(body.cron) });
    if (!okKey) return json({ ok: false }, 403);
    if (!TOKEN || !LOC) return json({ ok: true, note: "GHL not set up yet." });
    const { data: lock } = await db.rpc("take_lock", { p_name: "ghl_tick" });
    if (!lock) return json({ ok: true, busy: true });
    const out: Row = {};
    try {
      out.auto = await autoSend(db, ghlSet, unsubUrl).catch((e) => ({ error: String(e).slice(0, 200) }));
      out.calendar = await calendarTick(db).catch((e) => ({ error: String(e).slice(0, 200) }));
      out.daily = await dailyTick(db, studio, ghlSet, hubBase).catch((e) => ({ error: String(e).slice(0, 200) }));
      out.mail = await mailTick(db, 35000, fnUrl, unsubUrl).catch((e) => ({ error: String(e).slice(0, 200) }));
      out.inbox = await inboxSync(db, 70000).catch((e) => ({ error: String(e).slice(0, 200) }));
    } finally { await db.rpc("drop_lock", { p_name: "ghl_tick" }); }
    return json({ ok: true, ...out });
  }

  // staff
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: staff } = await user.rpc("is_staff");
  if (!staff) return json({ ok: false, error: "Staff only." }, 403);
  const { data: me } = await user.rpc("my_staff_id");
  // the same permissions as the hub's screens (Settings, Permissions), checked in the database
  const may = async (action: string, level: "read" | "write") => !!(await user.rpc("can_do", { p_do: action, p_level: level })).data;
  const noAccess = () => json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Permissions." }, 403);
  const act = s(body.act || "check");
  if (!TOKEN) return json({ ok: false, connected: false, error: "No GHL token yet. Add GHL_TOKEN in Supabase: Edge Functions, Secrets." });
  if (!LOC) return json({ ok: false, connected: false, error: "No GHL location ID yet. Add it in Settings, GHL." });
  const fail = (e: unknown) => json({ ok: false, error: e instanceof Error ? e.message : String(e) });

  try {
    if (act === "daily-test") {
      if (!(await may("settings.studio", "write"))) return noAccess();
      try { return json({ ok: true, ...(await dailySend(db, studio, hubBase, s(me))) }); } catch (e) { return fail(e); }
    }
    if (act === "daily-preview") {
      if (!(await may("settings.studio", "write"))) return noAccess();
      const m = await dailyBuild(db, studio, hubBase); return json({ ok: true, subject: m.subject, html: m.html });
    }
    if (act === "check") {
      if (!(await may("settings.ghl", "read"))) return noAccess();
      const r = await call("POST", "/contacts/search", { locationId: LOC, page: 1, pageLimit: 1 }, "2021-07-28");
      if (r.code !== 200) return json({ ok: false, connected: false, error: `GHL did not accept the token for this location (answer ${r.code}: ${r.text}).` });
      const c = await call("GET", "/conversations/search" + qs({ locationId: LOC, limit: 1 }));
      return json({ ok: true, connected: true, contacts: Number(r.body.total ?? 0), inbox: c.code === 200, inboxError: c.code === 200 ? "" : `Inbox: GHL answered ${c.code}. Add the conversation scopes to the private integration.` });
    }

    if (act === "calendars") { // for the calendar boxes in Settings, GHL
      if (!(await may("settings.ghl", "read"))) return noAccess();
      const r = await calendarList();
      if (r.code !== 200) return json({ ok: false, error: `GHL wouldn't list its calendars (answer ${r.code}). Add the scopes View Calendars, View Calendar Events and Edit Calendar Events to the private integration in GHL.` });
      return json({ ok: true, list: r.list });
    }

    if (act === "pull") {
      if (!(await may("settings.ghl", "write"))) return noAccess();
      const started = s(body.started) || new Date().toISOString(), t0 = Date.now();
      let page = Math.max(1, Number(body.page) || 1), got = 0, more = true;
      while (more && Date.now() - t0 < 45000) {
        const r = await call("POST", "/contacts/search", { locationId: LOC, page, pageLimit: 100, sort: [{ field: "dateAdded", direction: "desc" }] }, "2021-07-28");
        if (r.code !== 200) return json({ ok: false, error: `GHL answered ${r.code} while listing contacts: ${r.text}` });
        const list = (r.body.contacts as Row[] | undefined) ?? [];
        const rows = list.map((c) => ({
          id: s(c.id), name: s(c.contactName ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).trim() || null,
          phone: c.phone ? s(c.phone) : null, mobile9: last9(c.phone), email: c.email ? s(c.email) : null,
          tags: Array.isArray(c.tags) ? (c.tags as unknown[]).map(String) : [], source: c.source ? s(c.source) : null,
          added_at: c.dateAdded ? s(c.dateAdded) : null, pulled_at: started,
        }));
        if (rows.length) { const { error } = await db.from("ghl_contacts").upsert(rows); if (error) return json({ ok: false, error: error.message }); }
        got += rows.length; page++; more = list.length === 100 && page <= 100;
      }
      if (more) return json({ ok: true, more: true, page, started, got });
      await db.from("ghl_contacts").delete().lt("pulled_at", started);
      await db.rpc("ghl_quiet"); // nobody we've heard from in 12 months: hidden in the hub
      const { count } = await db.from("ghl_contacts").select("id", { count: "exact", head: true });
      await putSetting(db, "ghl", { ...(await setting(db, "ghl")), location_id: LOC, last_pull: new Date().toISOString(), contacts: count ?? 0 });
      return json({ ok: true, more: false, got, contacts: count ?? 0 });
    }

    // the Inbox: fetch now (the screen calls this when it opens), and reply in a conversation
    if (act === "sync") {
      if (!(await may("inbox.chats", "read"))) return noAccess();
      const { data: lock } = await db.rpc("take_lock", { p_name: "ghl_tick" });
      if (!lock) return json({ ok: true, busy: true });
      try { return json({ ok: true, ...(await inboxSync(db, 25000)) }); } finally { await db.rpc("drop_lock", { p_name: "ghl_tick" }); }
    }
    if (act === "reply") {
      if (!(await may("inbox.send", "write"))) return noAccess();
      const { data: t } = await db.from("msg_threads").select("id, contact_id, name, phone, email, handler").eq("id", s(body.conv)).maybeSingle();
      if (!t?.contact_id) return json({ ok: false, error: "Conversation not found." }, 404);
      const ch = s(body.channel || "sms");
      let gid = "", text = s(body.text).trim(), subject = "";
      if (!text) return json({ ok: false, error: "Write a message first." }, 400);
      if (ch === "sms") {
        if (EMOJI.test(text)) return json({ ok: false, error: "Texts can't contain emoji." }, 400);
        text = smsClean(text); if (text.length > 640) return json({ ok: false, error: LONG }, 400);
        gid = await counted(db, await claimUse(db, "text", s(me) || null, false, last9(t.phone) || s(t.contact_id)), () => sendSms(s(t.contact_id), text));
      } else if (ch === "email") {
        const { data: lastIn } = await db.from("msg_messages").select("subject, email_id").eq("conv_id", t.id).eq("channel", "email").order("at", { ascending: false }).limit(1).maybeSingle();
        subject = s(body.subject).trim() || (lastIn?.subject ? (/^re:/i.test(s(lastIn.subject)) ? s(lastIn.subject) : "Re: " + s(lastIn.subject)) : "Ascendance Academy");
        const html = shell(words(text), await setting(db, "studio"));
        gid = await counted(db, await claimUse(db, "email", s(me) || null, false), () => sendEmail(s(t.contact_id), subject, html, text, s(lastIn?.email_id) || undefined));
      } else return json({ ok: false, error: "That channel can't be sent from the hub." }, 400);
      const { data: who } = await db.from("staff").select("name").eq("id", me).maybeSingle();
      const id = gid || "hub-" + crypto.randomUUID();
      await db.from("msg_messages").upsert({ id, conv_id: t.id, dir: "out", channel: ch, subject: subject || null, body: text, at: new Date().toISOString(), status: "sent", source: "hub", auto: false, by_name: s(who?.name) });
      await db.rpc("msg_thread_refresh", { p_id: t.id });
      if (!t.handler) await db.from("msg_threads").update({ handler: me }).eq("id", t.id);
      await db.from("audit").insert({ action: "inbox_reply", detail: { conv: t.id, channel: ch }, by: me });
      return json({ ok: true, id });
    }

    // one prepared message, now
    if (act === "send-one") {
      if (!(await may("automations.queue", "write"))) return noAccess();
      const { data: m } = await db.from("outbox").select(OUTCOLS).eq("id", s(body.id)).maybeSingle();
      if (!m) return json({ ok: false, error: "Message not found." }, 404);
      return json(await sendRow(db, m as Msg, (me as string | null) ?? null, unsubUrl));
    }
    // a staff member writes to one family: a text, or an email
    if (act === "text" || act === "email") {
      if (!(await may("inbox.send", "write"))) return noAccess();
      const text = s(body.text).trim(), subject = s(body.subject).trim();
      if (!text) return json({ ok: false, error: "Write a message first." }, 400);
      if (act === "text" && text.length > 640) return json({ ok: false, error: LONG }, 400);
      if (act === "email" && !subject) return json({ ok: false, error: "Add a subject." }, 400);
      const { data: f } = await db.from("families").select("id, parent_first, parent_last, mobile, email").eq("id", s(body.family_id)).maybeSingle();
      if (!f) return json({ ok: false, error: "Family not found." }, 404);
      let nice = ""; // a joining link goes out as a proper email, made from the saved form; the words above are the plain copy
      if (act === "email" && body.join) {
        const { data: j } = await db.from("joins").select("token, kids, weekly, due, due_note, facts").eq("id", s(body.join)).eq("family_id", f.id).eq("status", "open").maybeSingle();
        if (!j) return json({ ok: false, error: "That joining link has been replaced or finished." }, 404);
        nice = joinMail(j, s(f.parent_first), await setting(db, "studio"), `${hubBase}/j/${s(j.token)}`);
      }
      const { data: row, error } = await db.from("outbox").insert({ family_id: f.id, channel: act === "text" ? "sms" : "email", to_name: [f.parent_first, f.parent_last].filter(Boolean).join(" "),
        to_addr: act === "text" ? f.mobile : f.email, subject: act === "email" ? subject : null, body: act === "text" ? smsClean(text) : text, status: "queued" }).select(OUTCOLS).single();
      if (error || !row) return json({ ok: false, error: error?.message ?? "Could not save the message." });
      const r = await sendRow(db, row as Msg, (me as string | null) ?? null, unsubUrl, false, nice);
      if (!r.ok && "limit" in r) await db.from("outbox").delete().eq("id", s(row.id)).eq("status", "queued"); // the form is still open with their words, so don't leave a second copy
      return json(r);
    }

    // family emails
    if (act === "mail-test") {
      if (!(await may("mail.drafts", "write"))) return noAccess();
      const { data: j } = await db.from("mail_jobs").select("subject, html").eq("id", s(body.job)).maybeSingle();
      if (!j) return json({ ok: false, error: "Email not found." }, 404);
      const { data: who } = await db.from("staff").select("name, email, mobile").eq("id", me).maybeSingle();
      if (!who?.email) return json({ ok: false, error: "Your staff record has no email." });
      const first = s(who.name).split(/\s+/)[0];
      const html = personalise(s(j.html), first, "0".repeat(32), fnUrl, unsubUrl, true);
      await counted(db, await claimUse(db, "email", s(me), false), async () => sendEmail(await contactForEmail(s(who.email), s(who.name), s(who.mobile)), "[TEST] " + s(j.subject).replace(/\{\{\s*first\s*\}\}/g, first), html, stripHtml(html)));
      return json({ ok: true, to: who.email });
    }
    if (act === "mail-start") {
      if (!(await may("mail.send", "write"))) return noAccess();
      const { data: j } = await db.from("mail_jobs").select("id, status, subject, html").eq("id", s(body.job)).maybeSingle();
      if (!j || j.status !== "draft") return json({ ok: false, error: "This email has already been sent or scheduled." });
      if (!s(j.subject).trim() || !s(j.html).trim()) return json({ ok: false, error: "Add a subject and the email first." });
      if (/\[check:|\{\{\s*(?!first|unsubscribe)[^}]+\}\}/.test(s(j.html) + s(j.subject))) return json({ ok: false, error: "There's a gap still to fill in (a [check: …] or {{…}})." });
      const ids = ((body.families as string[] | undefined) ?? []).map(String);
      const { data: fams } = await db.from("families").select("id, parent_first, email").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      const { data: sup } = await db.from("mail_suppress").select("email");
      const blocked = new Set((sup ?? []).map((x) => s(x.email).toLowerCase())), seen = new Set<string>(), items: Row[] = [];
      for (const f of fams ?? []) { const em = s(f.email).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || blocked.has(em) || seen.has(em)) continue; seen.add(em);
        items.push({ job: j.id, family_id: f.id, email: em, first: s(f.parent_first) }); }
      if (!items.length) return json({ ok: false, error: "Nobody to send to (no emails, or all unsubscribed)." });
      if (Number(body.expect) !== items.length) return json({ ok: false, error: `The list changed: it's now ${items.length} families, not ${body.expect}. Check it and send again.` });
      const links: string[] = []; s(j.html).replace(/href="(https?:[^"]+)"/g, (_a, l) => { links.push(l); return ""; });
      for (let i = 0; i < items.length; i += 500) { const { error } = await db.from("mail_items").insert(items.slice(i, i + 500)); if (error) return json({ ok: false, error: error.message }); }
      const at = body.send_at ? new Date(s(body.send_at)) : new Date();
      if (isNaN(at.getTime()) || at.getTime() > Date.now() + 60 * 864e5) return json({ ok: false, error: "Pick a time in the next 60 days." });
      const { error: startErr } = await db.from("mail_jobs").update({ status: "scheduled", send_at: at.toISOString(), total: items.length, links, approved_by: me, audience: body.audience ?? {} }).eq("id", j.id);
      if (startErr) { await db.from("mail_items").delete().eq("job", j.id); return json({ ok: false, error: startErr.message }); }
      await db.from("audit").insert({ action: "mail_start", detail: { job: j.id, total: items.length, send_at: at.toISOString() }, by: me });
      return json({ ok: true, total: items.length, send_at: at.toISOString() });
    }
    if (act === "mail-stop") {
      if (!(await may("mail.send", "write"))) return noAccess();
      await db.from("mail_jobs").update({ status: "stopped", finished_at: new Date().toISOString() }).eq("id", s(body.job)).in("status", ["scheduled", "sending"]);
      return json({ ok: true });
    }
    if (act === "mail-resend") { // a copy for the families who didn't open it
      if (!(await may("mail.send", "write"))) return noAccess();
      const { data: j } = await db.from("mail_jobs").select("*").eq("id", s(body.job)).maybeSingle();
      if (!j) return json({ ok: false, error: "Email not found." }, 404);
      const { data: items } = await db.from("mail_items").select("family_id").eq("job", j.id).eq("status", "sent").is("opened_at", null);
      const { data: n, error } = await db.from("mail_jobs").insert({ name: j.name + " (to non-openers)", subject: s(body.subject) || j.subject, design: j.design, html: j.html, parent: j.id, created_by: me }).select("id").single();
      if (error) return fail(error.message);
      return json({ ok: true, job: n.id, families: (items ?? []).map((x) => x.family_id).filter(Boolean) });
    }

    return json({ ok: false, error: "Unknown request." }, 400);
  } catch (e) { console.log(act + " " + String(e).slice(0, 300)); return fail(e); }
});
