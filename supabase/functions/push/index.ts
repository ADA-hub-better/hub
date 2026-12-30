// Ascendance Hub: phone alerts for staff (web push).
//  - The 1-minute timer (pg_cron, with the key in private.cron_key) looks for new things staff should know about and
//    sends a notification to every phone or computer that turned alerts on: new replies in the Inbox, new website
//    bookings, messages from the parent app, serious incidents and messages that failed to send. From 23 Dec 2026 also:
//    approvals waiting on an owner (owners), new enquiries, event bookings and class changes (office), roll not marked
//    15 minutes after a class (the teacher and office; never on closed days), and tasks from an owner (the person it is for).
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

type Alert = { title: string; body: string; url: string; who: "all" | "office" | "owners" | "staff"; tag: string; to?: string[]; need?: string };
// need: the permission that opens what it is about (0070). Nobody is told about something they aren't allowed to see.
// who: all = every staff member; office = owners, managers and front desk; owners = owners only; staff = only the people in `to`.
async function sendAll(db: SupabaseClient, alerts: Alert[], onlyStaff?: string) {
  if (!alerts.length) return { sent: 0 };
  let q = db.from("push_subs").select("id, endpoint, p256dh, auth, staff_id, staff:staff_id(role, active)");
  if (onlyStaff) q = q.eq("staff_id", onlyStaff);
  const { data: subs } = await q;
  let sent = 0, gone = 0;
  const asked = new Map<string, boolean>();
  const may = async (staff: string, need: string) => { const k = staff + need; if (!asked.has(k)) asked.set(k, (await db.rpc("staff_may", { p_staff: staff, p_do: need, p_level: "read" })).data === true); return asked.get(k)!; };
  for (const sub of (subs ?? []) as Row[]) {
    const st = (sub.staff ?? {}) as Row;
    if (st.active === false) continue;
    for (const a of alerts) {
      if (a.who === "office" && st.role === "teacher") continue;
      if (a.who === "owners" && st.role !== "owner") continue;
      if (a.who === "staff" && !(a.to ?? []).includes(s(sub.staff_id))) continue;
      if (a.need && !(await may(s(sub.staff_id), a.need))) continue;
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
    for (const m of fresh.slice(-5)) alerts.push({ title: `${name.get(s(m.conv_id)) ?? "A family"} (${m.channel === "email" ? "email" : "text"})`, body: cut(s(m.subject ? m.subject + ": " : "") + s(m.body), 140), url: "#/inbox", who: "office", need: "inbox.chats", tag: "msg-" + m.conv_id });
    if (fresh.length > 5) alerts.push({ title: "Inbox", body: `${fresh.length - 5} more new messages`, url: "#/inbox", who: "office", need: "inbox.chats", tag: "msg-more" });
    fresh.forEach((m) => seen.add(s(m.id)));
  }
  const { data: reqs } = await db.from("pass_requests").select("child_first, parent_first").gt("created_at", since);
  for (const r of (reqs ?? []) as Row[]) alerts.push({ title: "New class pass booking", body: `${s(r.child_first)}, booked by ${s(r.parent_first)} on the website`, url: "#/passes", who: "office", need: "passes.web", tag: "web" });
  const { data: tasks } = await db.from("tasks").select("title").gt("created_at", since).or("title.like.Message from the parent app%,title.like.Waitlist:%,title.like.Re-enrolment%,title.like.Privacy:%");
  for (const t of (tasks ?? []) as Row[]) if (s(t.title).startsWith("Privacy:")) alerts.push({ title: "Privacy request", body: "A family asked us to delete their data. Open Settings, Privacy.", url: "#/settings", who: "office", need: "settings.privacy", tag: "privacy" }); else alerts.push({ title: s(t.title).startsWith("Message") ? "Parent app message" : s(t.title).startsWith("Waitlist") ? "Waitlist" : "Re-enrolment", body: cut(s(t.title).replace(/^Message from the parent app: /, ""), 140), url: "#/today", who: "office", need: "today.tasks", tag: "task" });
  const { data: inc } = await db.from("incidents").select("severity").gt("created_at", since).in("severity", ["serious", "moderate"]);
  for (const i of (inc ?? []) as Row[]) alerts.push({ title: i.severity === "serious" ? "Serious incident reported" : "Incident reported", body: "Open the hub to read it.", url: "#/incidents", who: "all", need: "incidents.reports", tag: "inc" });
  const { count: failed } = await db.from("outbox").select("id", { count: "exact", head: true }).eq("status", "failed");
  if ((failed ?? 0) > (state.failed ?? 0)) alerts.push({ title: "Messages failed to send", body: `${(failed ?? 0) - (state.failed ?? 0)} text or email didn't go out. Open Automatic messages to retry.`, url: "#/messages", who: "office", need: "automations.queue", tag: "failed" });

  // ---- 23 Dec 2026 (Mark): the alerts staff asked for ----
  const once = (k: string) => { if (seen.has(k)) return false; seen.add(k); return true; };
  // 1. Holds, early stops, event packs and print requests waiting on an owner (owners only)
  const { data: hw } = await db.from("holds").select("id, ref, staff_note").eq("status", "waiting");
  for (const h of (hw ?? []) as Row[]) if (once("hold-" + h.id)) alerts.push({ title: "Hold to approve", body: `${s(h.ref)}${/Recommended/.test(s(h.staff_note)) ? ": a manager has made a recommendation" : ": waiting for your yes or no"}`, url: "#/approvals", who: "owners", tag: "appr-" + h.id });
  const { data: cw } = await db.from("cancellations").select("id, ref").eq("status", "awaiting");
  for (const c of (cw ?? []) as Row[]) if (once("cx-" + c.id)) alerts.push({ title: "Cancellation to approve", body: `${s(c.ref)}: waiting for your decision`, url: "#/approvals", who: "owners", tag: "appr-" + c.id });
  const { data: ew } = await db.from("events").select("id, name").eq("pack", "review");
  for (const k of [...seen]) if (k.startsWith("evp-") && ew && !ew.some((e) => k === "evp-" + e.id)) seen.delete(k);
  if (ew?.length) { // to the person an owner picked on the Ideas screen, or the owners. Sent again after changes counts as new.
    const { data: it } = await db.from("settings").select("value").eq("key", "ideas").maybeSingle(), to = s((it?.value as Row)?.to), ok = to ? (await db.rpc("staff_may", { p_staff: to, p_do: "events.approve", p_level: "write" })).data === true : false;
    for (const e of ew as Row[]) if (once("evp-" + e.id)) alerts.push({ title: "New event to approve", body: `${s(e.name)} is built and ready to look at`, url: "#/events/" + e.id, ...(ok ? { who: "staff" as const, to: [to] } : { who: "owners" as const }), need: "events.approve", tag: "appr-" + e.id });
  }
  const { data: pw } = await db.from("print_requests").select("id, title").eq("status", "requested");
  for (const x of (pw ?? []) as Row[]) if (once("pr-" + x.id)) alerts.push({ title: "Print request", body: cut(s(x.title), 140), url: "#/prints", who: "owners", tag: "appr-" + x.id });
  const { data: ro } = await db.from("shifts").select("date").eq("status", "review");
  if (ro?.length) { // one alert each time a week is submitted, to the person who reviews the roster (or the owners)
    const { data: rs } = await db.from("settings").select("value").eq("key", "roster").maybeSingle(), boss = s((rs?.value as Row | null)?.reviewer);
    const { data: weeks } = await db.from("roster_weeks").select("week, submitted_at").is("decision", null).not("submitted_at", "is", null);
    for (const w of (weeks ?? []) as Row[]) { const last = new Date(Date.parse(s(w.week)) + 6 * 864e5).toISOString().slice(0, 10); if (ro.some((x) => s(x.date) >= s(w.week) && s(x.date) <= last) && once("ros-" + w.week + "-" + w.submitted_at)) alerts.push({ title: "Roster to review", body: `Week of ${new Date(s(w.week)).toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "UTC" })}`, url: "#/roster/" + w.week, who: boss ? "staff" : "owners", to: [boss], tag: "ros-" + w.week }); }
  }
  // teachers asking to run an event or teach a routine: to the person an owner picked on the Ideas screen, or everyone who can approve. A new answer counts as new.
  const { data: iw } = await db.from("ideas").select("id, kind, title, talk").eq("status", "sent");
  if (iw?.length) { const { data: it } = await db.from("settings").select("value").eq("key", "ideas").maybeSingle(), to = s((it?.value as Row)?.to);
    const ok = to ? (await db.rpc("staff_may", { p_staff: to, p_do: "ideas.approve", p_level: "write" })).data === true : false;
    for (const x of iw as Row[]) { const n = ((x.talk ?? []) as Row[]).length; if (once("idea-" + x.id + "-" + n)) alerts.push({ title: n ? "A teacher answered your question" : x.kind === "event" ? "A teacher wants to run an event" : "A teacher wants to teach a new routine", body: cut(s(x.title), 140), url: "#/ideas", ...(ok ? { who: "staff" as const, to: [to] } : { who: "all" as const }), need: "ideas.approve", tag: "idea-" + x.id }); } }
  // 2. New enquiries and event bookings (office)
  const { data: leads } = await db.from("families").select("id, parent_first, source").eq("status", "lead").gt("created_at", since);
  for (const f of (leads ?? []) as Row[]) if (!s(f.source).startsWith("Event:") && once("lead-" + f.id)) alerts.push({ title: "New enquiry", body: `${s(f.parent_first) || "A family"}${f.source ? " (" + s(f.source) + ")" : ""}`, url: "#/family/" + f.id, who: "office", need: "families.list", tag: "lead" });
  const { data: bk } = await db.from("event_bookings").select("ref, child_first, status, events:event_id(name)").in("status", ["paid", "pay_at_studio"]).gte("created_at", new Date(now.getTime() - 2 * 864e5).toISOString());
  const refs = new Map<string, Row[]>(); for (const b of (bk ?? []) as Row[]) refs.set(s(b.ref), [...(refs.get(s(b.ref)) ?? []), b]);
  for (const [ref, rows] of refs) if (once("bk-" + ref)) alerts.push({ title: "Event booking", body: `${[...new Set(rows.map((r) => s(r.child_first)))].join(", ")} booked for ${s((rows[0].events as Row)?.name)}${rows[0].status === "paid" ? " (paid)" : " (to pay at the studio)"}`, url: "#/events", who: "office", need: "events.bookings", tag: "bk-" + ref });
  // 3. Class changes (office)
  const { data: ch } = await db.from("changes").select("id, ref").gt("created_at", since);
  for (const c of (ch ?? []) as Row[]) if (once("ch-" + c.id)) alerts.push({ title: "Class change", body: `${s(c.ref)}: a family is changing classes. Check it in Holds & cancels.`, url: "#/memberships", who: "office", need: "memberships.changes", tag: "ch" });
  // 4. Roll not marked: 15 minutes after a class ends with no attendance (the class teacher and the office); never on closed days
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(now).map((x) => [x.type, x.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`, mins = Number(parts.hour) * 60 + Number(parts.minute);
  const dow = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(s(parts.weekday));
  const { data: closed } = await db.rpc("studio_closed", { p_day: today });
  if (!closed) {
    const { data: cls } = await db.from("classes").select("id, name, end_time, teacher_id").eq("active", true).eq("day", dow);
    const due = ((cls ?? []) as Row[]).filter((c) => { const [h, m] = s(c.end_time).split(":").map(Number); const end = h * 60 + m; return mins >= end + 15 && mins <= end + 180 && !seen.has("roll-" + c.id + "-" + today); });
    if (due.length) {
      const { data: att } = await db.from("attendance").select("class_id").eq("date", today).in("class_id", due.map((c) => c.id));
      const marked = new Set(((att ?? []) as Row[]).map((a) => s(a.class_id)));
      for (const c of due) if (!marked.has(s(c.id)) && once("roll-" + c.id + "-" + today)) {
        alerts.push({ title: "Roll not marked", body: `${s(c.name)} finished at ${s(c.end_time).slice(0, 5)}. Please mark the roll.`, url: "#/class/" + c.id + "/" + today, who: "office", need: "timetable.roll", tag: "roll-" + c.id });
        if (c.teacher_id) alerts.push({ title: "Roll not marked", body: `${s(c.name)} finished at ${s(c.end_time).slice(0, 5)}. Please mark the roll.`, url: "#/class/" + c.id + "/" + today, who: "staff", need: "timetable.roll", to: [s(c.teacher_id)], tag: "roll-" + c.id });
      }
    }
  }
  // 5. Tasks from an owner (Natasha or Mark) go to the person they're for
  const { data: owners } = await db.from("staff").select("id, name").eq("role", "owner");
  const own = new Map(((owners ?? []) as Row[]).map((o) => [s(o.id), s(o.name)]));
  if (own.size) {
    const { data: ot } = await db.from("tasks").select("id, title, assigned_to, created_by").gt("created_at", since).in("created_by", [...own.keys()]).not("assigned_to", "is", null);
    for (const t of (ot ?? []) as Row[]) if (s(t.assigned_to) !== s(t.created_by) && once("task-" + t.id)) alerts.push({ title: `From ${own.get(s(t.created_by)) || "an owner"}`, body: cut(s(t.title), 140), url: "#/today", who: "staff", to: [s(t.assigned_to)], tag: "task-" + t.id });
  }

  // 6. Someone with no shift asked on the tablet or My Day for an extra one: everyone who can approve it
  const { data: asks } = await db.rpc("clock_alerts");
  for (const a of (asks ?? []) as Row[]) if (once("ask-" + a.id)) alerts.push({ title: "Extra shift to approve", body: `${s(a.name)} isn't on the roster and started at ${s(a.started)}. Approve or decline it on My Day.`, url: "#/today", who: "staff", to: (a.managers ?? []) as string[], tag: "ask-" + a.id });

  const out = await sendAll(db, alerts);
  await db.from("settings").upsert({ key: "push_state", value: { at: now.toISOString(), seen: [...seen].slice(-800), failed: failed ?? 0 } });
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
