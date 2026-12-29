// Ascendance Hub: bridge to EFC Aquila (reads; writes only check-ins, and only when switched on).
// The key lives only in the Supabase secret EFC_KEY. Callers must be signed-in staff; everything else follows their permissions.
// Attendance sync: EFC check-ins become hub attendance; hub attendance is checked in on EFC only when switched on in Settings.
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

const BASES = ["https://api.efcaquila.com", "https://api.efcaquila.net"];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
let BASE = "";

async function efcGet(key: string, path: string): Promise<{ code: number; body: unknown }> {
  const order = BASE ? [BASE, ...BASES.filter((b) => b !== BASE)] : BASES;
  let last = 0;
  for (const b of order) {
    const r = await fetch(b + path, { headers: { "X-API-KEY": key, Accept: "application/json" } });
    if (r.ok) { BASE = b; return { code: 200, body: await r.json().catch(() => null) }; }
    last = r.status; await r.body?.cancel();
    if (r.status !== 401 && r.status !== 403 && r.status !== 404) break; // only a refused key is worth trying on the other address
  }
  return { code: last, body: null };
}
const day = (v: unknown) => (v ? String(v).slice(0, 10) : null);
const num = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9) || null;

const sydDate = (offsetDays: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(Date.now() + offsetDays * 864e5));
/** The style an EFC class name stands for, the same as efc_style() in the database. */
function styleOf(name: unknown) {
  const p = String(name ?? "").trim();
  if (/grading|training|private|lunch|wonderland|DS$/i.test(p)) return null;
  if (/tiny stars/i.test(p)) return "tiny stars"; if (/^acro/i.test(p)) return "acro"; if (/^contemporary/i.test(p)) return "contemporary";
  if (/^circus/i.test(p)) return "circus"; if (/^(ballet|jazz|tap|hip hop|dance)$/i.test(p)) return p.toLowerCase();
  return null;
}
async function efcPost(key: string, path: string, body?: unknown): Promise<{ code: number; body: Row | null; text: string }> {
  const order = BASE ? [BASE, ...BASES.filter((b) => b !== BASE)] : BASES;
  let out = { code: 0, body: null as Row | null, text: "" };
  for (const b of order) { // a refused key (401/403) changed nothing, so the other address is tried
    const r = await fetch(b + path, { method: "POST", headers: { "X-API-KEY": key, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j: Row | null = null; try { j = JSON.parse(t); } catch { /* not json */ }
    out = { code: r.status, body: j, text: t.slice(0, 200) };
    if (r.status !== 401 && r.status !== 403) return out;
  }
  return out;
}
/** Class bookings for these days into efc_bookings (read only). */
async function pullBookings(key: string, L: string, db: SupabaseClient, dates: string[]) {
  const started = new Date().toISOString(), t0 = Date.now(); let got = 0, bad = 0;
  for (let i = 0; i < dates.length && Date.now() - t0 < 50000; i += 6) {
    const res = await Promise.all(dates.slice(i, i + 6).map(async (d) => ({ d, r: await efcGet(key, `${L}/calendar/sessions/${d}/bookings`) })));
    const rows: Row[] = [];
    for (const { d, r } of res) {
      if (r.code !== 200 || !Array.isArray(r.body)) { bad++; continue; }
      for (const x of r.body as Row[]) {
        const bk = (x.bookable ?? {}) as Row, m = (x.member ?? {}) as Row, ck = (x.checkIn ?? null) as Row | null;
        if (!m.id) continue;
        rows.push({ id: String(x.id ?? `${m.id}|${d}|${bk.id ?? bk.name}`), member_id: String(m.id), date: d, session_id: bk.id ? String(bk.id) : null,
          name: String(bk.name ?? x.name ?? "").trim() || null, start_time: String(x.startTime ?? bk.startTime ?? "").slice(0, 5) || null,
          end_time: String(x.endTime ?? bk.endTime ?? "").slice(0, 5) || null, status: x.status ? String(x.status) : null,
          attended: !!(x.attended || (ck && ck.status === "present")), pulled_at: started });
      }
    }
    for (let j = 0; j < rows.length; j += 500) { const { error } = await db.from("efc_bookings").upsert(rows.slice(j, j + 500)); if (error) return { got, bad, error: error.message }; }
    got += rows.length;
  }
  return { got, bad, error: "" };
}
/** Hub attendance (marked by staff or the kiosk) checked in on EFC: the booking they have, else a new booking for that class. */
async function pushToEfc(key: string, L: string, db: SupabaseClient, from: string, to: string) {
  const { data: rows } = await db.from("attendance").select("id, date, status, student:student_id(efc_id), class:class_id(name, start_time)")
    .gte("date", from).lte("date", to).in("status", ["present", "makeup", "trial"]).eq("source", "hub").is("efc_pushed_at", null).limit(30);
  const sessions: Record<string, Row[]> = {}, out = { checked_in: 0, already: 0, failed: 0, no_class: 0 };
  const done = (id: string, result: string, booking?: string) => db.from("attendance").update({ efc_pushed_at: new Date().toISOString(), efc_result: result, ...(booking ? { efc_booking: booking } : {}) }).eq("id", id);
  for (const a of (rows ?? []) as Row[]) {
    const mid = String((a.student as Row | null)?.efc_id ?? ""), c = (a.class ?? {}) as Row, d = String(a.date), id = String(a.id);
    const style = styleOf(c.name) ?? String(c.name ?? "").toLowerCase(), start = String(c.start_time ?? "").slice(0, 5);
    if (!mid) { await done(id, "Not linked to EFC"); continue; }
    const { data: bks } = await db.from("efc_bookings").select("id, name, start_time, attended").eq("member_id", mid).eq("date", d);
    const bk = ((bks ?? []) as Row[]).find((b) => styleOf(b.name) === style && String(b.start_time).slice(0, 5) === start);
    if (bk?.attended) { await done(id, "Already checked in on EFC", String(bk.id)); out.already++; continue; }
    let bid = bk ? String(bk.id) : "";
    if (!bid) {
      if (!sessions[d]) { const r = await efcGet(key, `${L}/calendar/sessions?dateFrom=${d}&dateTo=${d}`); sessions[d] = Array.isArray(r.body) ? r.body as Row[] : []; }
      const ses = sessions[d].find((x) => String(x.date ?? d).slice(0, 10) === d && styleOf(x.name) === style && String(x.startTime ?? "").slice(0, 5) === start);
      if (!ses) { await done(id, "No matching class in EFC that day"); out.no_class++; continue; }
      const nb = await efcPost(key, `${L}/calendar/sessions/${encodeURIComponent(String(ses.id))}/${d}/bookings`, { memberId: mid });
      bid = String(nb.body?.id ?? "");
      if (!(nb.code >= 200 && nb.code < 300 && bid)) { await done(id, `EFC would not book it (${nb.code} ${String(nb.body?.detail ?? nb.body?.title ?? nb.text).slice(0, 100)})`); out.failed++; continue; }
    }
    const ck = await efcPost(key, `${L}/calendar/bookings/${encodeURIComponent(bid)}/checkin?date=${d}`);
    if (ck.code >= 200 && ck.code < 300) { await done(id, "Checked in on EFC", bid); await db.from("efc_bookings").update({ attended: true }).eq("id", bid); out.checked_in++; }
    else { await done(id, `EFC did not check them in (${ck.code})`, bid); out.failed++; }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const body = (await req.json().catch(() => ({}))) as { act?: string; cursor?: string; started?: string; from?: string; to?: string; cron?: string; days?: number };
  let staff: unknown = false, sees: unknown = false, runs: unknown = false; // Settings, Permissions: EFC connection, Read and Write
  if (body.cron) { // the database timer (key in private.cron_key): the member and bookings pulls, the attendance sync and the write check
    const { data: ok } = await createClient(url, svc).rpc("cron_ok", { p: String(body.cron) });
    if (!ok || !["pull", "bookings", "sync", "writecheck", "levels"].includes(String(body.act))) return json({ ok: false }, 403);
    staff = sees = runs = true;
  } else {
    const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    staff = (await user.rpc("is_staff")).data; sees = (await user.rpc("can_do", { p_do: "settings.efc", p_level: "read" })).data; runs = (await user.rpc("can_do", { p_do: "settings.efc", p_level: "write" })).data;
  }
  if (!staff) return json({ ok: false, error: "Staff only." }, 403);
  const noAccess = () => json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Permissions." }, 403);
  const key = Deno.env.get("EFC_KEY") ?? "";
  if (!key) return json({ ok: false, connected: false, error: "No EFC key yet. Add EFC_KEY in Supabase: Edge Functions, Secrets." });
  const db = createClient(url, svc);

  const id = await efcGet(key, "/version/1/identity");
  const locs = ((id.body as { locations?: Row[] } | null)?.locations ?? []);
  if (id.code !== 200 || !locs.length) return json({ ok: false, connected: false, error: `EFC did not accept the key (answer ${id.code || "none"}).` });
  const loc = String(locs[0].id ?? locs[0].locationId ?? "");
  const L = "/version/1/locations/" + encodeURIComponent(loc);

  if (body.act === "check" || !body.act) {
    if (!sees) return noAccess();
    return json({ ok: true, connected: true, location: String(locs[0].name ?? ""), locations: locs.length });
  }

  if (body.act === "pull") {
    if (!runs) return noAccess();
    const started = body.started || new Date().toISOString(), t0 = Date.now();
    let cursor = body.cursor ?? "", got = 0;
    do {
      const r = await efcGet(key, `${L}/members/query?status=enrolled&pageSize=200` + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
      if (r.code !== 200 || !r.body) return json({ ok: false, error: `EFC answered ${r.code} while listing members.` });
      const b = r.body as { records?: Row[]; nextCursor?: string };
      const rows = (b.records ?? []).map((m) => ({
        id: String(m.id), reference: m.reference ? String(m.reference) : null,
        student: [m.firstName, m.lastName].filter(Boolean).join(" ").trim() || null, age: num(m.age),
        parent: [m.contactFirstName, m.contactLastName].filter(Boolean).join(" ").trim() || null,
        mobile: m.telephoneMobile ? String(m.telephoneMobile) : null, mobile9: last9(m.telephoneMobile), email: m.email ? String(m.email) : null,
        groups: ((m.groups as { name?: string }[] | undefined) ?? []).map((g) => g.name).filter(Boolean).join(", ") || null,
        last_attended: day(m.lastAttended), month_classes: num(m.monthlyAttended), total_classes: num(m.totalAttended),
        next_invoice: day(m.nextInvoiceDate), next_amount: num(m.nextInvoiceAmount), overdue: num(m.overdueBalance) ?? 0,
        enrolled_on: day(m.enrolledOn), pulled_at: started,
      }));
      if (rows.length) { const { error } = await db.from("efc_members").upsert(rows); if (error) return json({ ok: false, error: error.message }); }
      got += rows.length; cursor = b.nextCursor ?? "";
    } while (cursor && Date.now() - t0 < 45000);
    if (cursor) return json({ ok: true, more: true, cursor, started, got });
    // finished: anyone not seen in this pull is no longer enrolled in EFC
    await db.from("efc_members").delete().lt("pulled_at", started);
    const { count } = await db.from("efc_members").select("id", { count: "exact", head: true });
    const { data: had } = await db.from("settings").select("value").eq("key", "efc").maybeSingle();
    await db.from("settings").upsert({ key: "efc", value: { ...((had?.value ?? {}) as Row), location: String(locs[0].name ?? ""), last_pull: new Date().toISOString(), members: count ?? 0 } });
    return json({ ok: true, more: false, members: count ?? 0 });
  }

  // 22 Dec 2026 (Mark): each member's levels from EFC (their programmes and current grade), read only. Worked through in pages,
  // from the daily timer or Settings → EFC; each page carries on from where the last one stopped.
  if (body.act === "levels") {
    if (!runs) return noAccess();
    const { data: es } = await db.from("settings").select("value").eq("key", "efc").maybeSingle(); const ev = (es?.value ?? {}) as Row;
    // the timer: carry on a round in progress, or start a new one once a day
    if (body.cron && !Number(ev.levels_from) && ev.last_levels && Date.now() - new Date(String(ev.last_levels)).getTime() < 20 * 3600e3) return json({ ok: true, note: "levels done today" });
    const t0 = Date.now(), from = Math.max(0, Number(body.cron ? ev.levels_from : body.from) || 0);
    const { data: ms } = await db.from("efc_members").select("id").order("id").range(from, from + 399);
    const list = (ms ?? []) as { id: string }[]; let i = 0, done = 0, failed = 0;
    while (i < list.length && Date.now() - t0 < 40000) {
      const batch = list.slice(i, i + 8); i += batch.length;
      await Promise.all(batch.map(async (m) => {
        const r = await efcGet(key, `${L}/members/${encodeURIComponent(m.id)}/enrolment`);
        if (r.code !== 200 || !r.body) { failed++; return; }
        const progs = (((r.body as Row).programmes ?? []) as Row[]).map((p) => {
          const g = (p.grade ?? {}) as Row;
          return { p: String(p.name ?? ""), g: String(g.name ?? ""), at: day(g.awardedOn ?? g.dateAwarded ?? g.promotedOn ?? g.startDate ?? null), n: num(g.order ?? g.sequence ?? g.position ?? null) };
        }).filter((x) => x.p);
        await db.from("efc_members").update({ levels: progs, levels_at: new Date().toISOString() }).eq("id", m.id); done++;
      }));
    }
    const next = from + i, more = i < list.length || list.length === 400;
    const { data: had } = await db.from("settings").select("value").eq("key", "efc").maybeSingle();
    await db.from("settings").upsert({ key: "efc", value: { ...((had?.value ?? {}) as Row), levels_from: more ? next : 0, ...(more ? {} : { last_levels: new Date().toISOString() }) } });
    return json({ ok: true, more, from: next, done, failed });
  }

  // the last few weeks of class bookings: which class each member really goes to (read only)
  if (body.act === "bookings") {
    if (!runs) return noAccess();
    const days = Math.min(42, Math.max(1, Number(body.days) || 28));
    const dates = Array.from({ length: days + 7 }, (_, i) => new Date(Date.now() + (7 - i) * 864e5).toISOString().slice(0, 10)); // next week too
    const r = await pullBookings(key, L, db, dates); if (r.error) return json({ ok: false, error: r.error });
    return json({ ok: true, ...r, days: dates.length });
  }

  // attendance both ways (the 10-minute timer, or "Sync now")
  if (body.act === "sync") {
    if (!runs) return noAccess();
    const t = sydDate(0), y = sydDate(-1), out: Row = {};
    const pulled = await pullBookings(key, L, db, [y, t]); if (pulled.error) return json({ ok: false, error: pulled.error });
    const { data: added, error } = await db.rpc("efc_att_sync", { p_from: y, p_to: t });
    if (error) return json({ ok: false, error: error.message });
    out.from_efc = added ?? 0; out.bookings = pulled.got;
    const { data: set } = await db.from("settings").select("value").eq("key", "efc").maybeSingle();
    const efcSet = (set?.value ?? {}) as Row;
    out.to_efc = efcSet.push_on ? await pushToEfc(key, L, db, y, t) : "off";
    await db.from("settings").upsert({ key: "efc", value: { ...efcSet, last_sync: new Date().toISOString(), last_sync_result: out } });
    return json({ ok: true, ...out });
  }

  // can this key write to EFC? Asks EFC to check in a booking that doesn't exist: nothing can change.
  if (body.act === "writecheck") {
    if (!runs) return noAccess();
    const r = await efcPost(key, `${L}/calendar/bookings/00000000-0000-0000-0000-000000000000/checkin?date=${sydDate(0)}`);
    const write = r.code !== 401 && r.code !== 403;
    const { data: set } = await db.from("settings").select("value").eq("key", "efc").maybeSingle();
    await db.from("settings").upsert({ key: "efc", value: { ...((set?.value ?? {}) as Row), can_write: write, write_checked: new Date().toISOString() } });
    return json({ ok: true, write, code: r.code });
  }

  if (body.act === "sessions") {
    const from = body.from ?? new Date().toISOString().slice(0, 10), to = body.to ?? from;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json({ ok: false, error: "Dates must be YYYY-MM-DD." }, 400);
    const r = await efcGet(key, `${L}/calendar/sessions?dateFrom=${from}&dateTo=${to}`);
    return json({ ok: r.code === 200, sessions: r.body ?? [], code: r.code });
  }

  return json({ ok: false, error: "Unknown request." }, 400);
});
