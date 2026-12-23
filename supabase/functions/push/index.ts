// Ascendance Hub: phone alerts for staff (web push).
//  - The 1-minute timer (pg_cron, with the key in private.cron_key) looks for new things staff should know about and
//    sends a notification to every phone or computer that turned alerts on: new replies in the Inbox, new website
//    bookings, messages from the parent app, serious incidents and messages that failed to send.
//  - Staff (signed in): "key" makes the alert keys the first time and returns the public half; "test" sends a test alert
//    to your own devices.
// The private key is made here and lives only in private.vapid (read through vapid_get, service role only).
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

async function keys(db: SupabaseClient, studio: Row) {
  const { data } = await db.rpc("vapid_get");
  let k = data as { public: string; private: string } | null;
  if (!k?.public) {
    const g = webpush.generateVAPIDKeys();
    await db.rpc("vapid_set", { p_public: g.publicKey, p_private: g.privateKey });
    const again = await db.rpc("vapid_get"); k = again.data as { public: string; private: string };
    await db.from("settings").upsert({ key: "push", value: { public: k.public } });
  }
  webpush.setVapidDetails("mailto:" + (s(studio.email) || "info@ascendanceacademy.com.au"), k.public, k.private);
  return k.public;
}

type Alert = { title: string; body: string; url: string; who: "all" | "office"; tag: string };
async function sendAll(db: SupabaseClient, alerts: Alert[], onlyStaff?: string) {
  if (!alerts.length) return { sent: 0 };
  let q = db.from("push_subs").select("id, endpoint, p256dh, auth, staff_id, staff:staff_id(role, active)");
  if (onlyStaff) q = q.eq("staff_id", onlyStaff);
  const { data: subs } = await q;
  let sent = 0, gone = 0;
  for (const sub of (subs ?? []) as Row[]) {
    const st = (sub.staff ?? {}) as Row;
    if (st.active === false) continue;
    for (const a of alerts) {
      if (a.who === "office" && st.role === "teacher") continue;
      try {
        await webpush.sendNotification({ endpoint: s(sub.endpoint), keys: { p256dh: s(sub.p256dh), auth: s(sub.auth) } }, JSON.stringify({ title: a.title, body: a.body, url: a.url, tag: a.tag }), { TTL: 6 * 3600 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { await db.from("push_subs").delete().eq("id", sub.id); gone++; break; }
        console.log("push " + code + " " + String(e).slice(0, 120));
      }
    }
  }
  return { sent, gone };
}

async function tick(db: SupabaseClient, studio: Row) {
  const { data: st } = await db.from("settings").select("value").eq("key", "push_state").maybeSingle();
  const state = (st?.value ?? {}) as { at?: string; seen?: string[]; failed?: number };
  const now = new Date(), since = state.at ?? new Date(now.getTime() - 3 * 6e4).toISOString();
  const seen = new Set(state.seen ?? []), alerts: Alert[] = [];
  const { count: subs } = await db.from("push_subs").select("id", { count: "exact", head: true });
  if (!subs) { await db.from("settings").upsert({ key: "push_state", value: { ...state, at: now.toISOString() } }); return { alerts: 0, note: "no devices" }; }

  // Inbox replies arrive through the GHL sync, sometimes a few minutes late: look back 30 minutes and skip ones already sent
  const { data: msgs } = await db.from("msg_messages").select("id, conv_id, body, subject, channel, at").eq("dir", "in").eq("auto", false)
    .gte("at", new Date(now.getTime() - 30 * 6e4).toISOString()).order("at").limit(40);
  const fresh = ((msgs ?? []) as Row[]).filter((m) => !seen.has(s(m.id)));
  if (fresh.length) {
    const { data: th } = await db.from("msg_threads").select("id, name").in("id", [...new Set(fresh.map((m) => s(m.conv_id)))]);
    const name = new Map(((th ?? []) as Row[]).map((t) => [s(t.id), s(t.name) || "A family"]));
    for (const m of fresh.slice(-5)) alerts.push({ title: `${name.get(s(m.conv_id)) ?? "A family"} (${m.channel === "email" ? "email" : "text"})`, body: cut(s(m.subject ? m.subject + ": " : "") + s(m.body), 140), url: "#/inbox", who: "office", tag: "msg-" + m.conv_id });
    if (fresh.length > 5) alerts.push({ title: "Inbox", body: `${fresh.length - 5} more new messages`, url: "#/inbox", who: "office", tag: "msg-more" });
    fresh.forEach((m) => seen.add(s(m.id)));
  }
  const { data: reqs } = await db.from("pass_requests").select("child_first, parent_first").gt("created_at", since);
  for (const r of (reqs ?? []) as Row[]) alerts.push({ title: "New class pass booking", body: `${s(r.child_first)}, booked by ${s(r.parent_first)} on the website`, url: "#/passes", who: "office", tag: "web" });
  const { data: tasks } = await db.from("tasks").select("title").gt("created_at", since).or("title.like.Message from the parent app%,title.like.Waitlist:%,title.like.Re-enrolment%,title.like.Privacy:%");
  for (const t of (tasks ?? []) as Row[]) if (s(t.title).startsWith("Privacy:")) alerts.push({ title: "Privacy request", body: "A family asked us to delete their data. Open Settings, Privacy.", url: "#/settings", who: "office", tag: "privacy" }); else alerts.push({ title: s(t.title).startsWith("Message") ? "Parent app message" : s(t.title).startsWith("Waitlist") ? "Waitlist" : "Re-enrolment", body: cut(s(t.title).replace(/^Message from the parent app: /, ""), 140), url: "#/today", who: "office", tag: "task" });
  const { data: inc } = await db.from("incidents").select("severity").gt("created_at", since).in("severity", ["serious", "moderate"]);
  for (const i of (inc ?? []) as Row[]) alerts.push({ title: i.severity === "serious" ? "Serious incident reported" : "Incident reported", body: "Open the hub to read it.", url: "#/incidents", who: "all", tag: "inc" });
  const { count: failed } = await db.from("outbox").select("id", { count: "exact", head: true }).eq("status", "failed");
  if ((failed ?? 0) > (state.failed ?? 0)) alerts.push({ title: "Messages failed to send", body: `${(failed ?? 0) - (state.failed ?? 0)} text or email didn't go out. Open Automatic messages to retry.`, url: "#/messages", who: "office", tag: "failed" });

  const out = await sendAll(db, alerts);
  await db.from("settings").upsert({ key: "push_state", value: { at: now.toISOString(), seen: [...seen].slice(-300), failed: failed ?? 0 } });
  return { alerts: alerts.length, ...out };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, svc);
  const body = (await req.json().catch(() => ({}))) as Row;
  const { data: sv } = await db.from("settings").select("value").eq("key", "studio").maybeSingle();
  const studio = (sv?.value ?? {}) as Row;
  try {
    if (body.cron) {
      const { data: okKey } = await db.rpc("cron_ok", { p: s(body.cron) });
      if (!okKey) return json({ ok: false }, 403);
      await keys(db, studio);
      return json({ ok: true, ...(await tick(db, studio)) });
    }
    const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: staff } = await user.rpc("is_staff");
    if (!staff) return json({ ok: false, error: "Staff only." }, 403);
    const { data: me } = await user.rpc("my_staff_id");
    const pub = await keys(db, studio);
    if (body.act === "test") return json({ ok: true, ...(await sendAll(db, [{ title: "Ascendance Hub", body: "Phone alerts are working on this device.", url: "#/today", who: "all", tag: "test" }], s(me))) });
    return json({ ok: true, public: pub });
  } catch (e) {
    console.log("push error " + String(e).slice(0, 300));
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
