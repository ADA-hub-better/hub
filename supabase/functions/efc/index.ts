// Ascendance Hub: read-only bridge to EFC Aquila.
// The key lives only in the Supabase secret EFC_KEY. Callers must be signed-in staff; pulling members needs owner/admin.
import { createClient } from "jsr:@supabase/supabase-js@2";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const body = (await req.json().catch(() => ({}))) as { act?: string; cursor?: string; started?: string; from?: string; to?: string; cron?: string; days?: number };
  let staff: unknown = false, admin: unknown = false;
  if (body.cron) { // the database timer (key in private.cron_key): only the read-only bookings pull
    const { data: ok } = await createClient(url, svc).rpc("cron_ok", { p: String(body.cron) });
    if (!ok || body.act !== "bookings") return json({ ok: false }, 403);
    staff = admin = true;
  } else {
    const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    staff = (await user.rpc("is_staff")).data; admin = (await user.rpc("is_admin")).data;
  }
  if (!staff) return json({ ok: false, error: "Staff only." }, 403);
  const key = Deno.env.get("EFC_KEY") ?? "";
  if (!key) return json({ ok: false, connected: false, error: "No EFC key yet. Add EFC_KEY in Supabase: Edge Functions, Secrets." });
  const db = createClient(url, svc);

  const id = await efcGet(key, "/version/1/identity");
  const locs = ((id.body as { locations?: Row[] } | null)?.locations ?? []);
  if (id.code !== 200 || !locs.length) return json({ ok: false, connected: false, error: `EFC did not accept the key (answer ${id.code || "none"}).` });
  const loc = String(locs[0].id ?? locs[0].locationId ?? "");
  const L = "/version/1/locations/" + encodeURIComponent(loc);

  if (body.act === "check" || !body.act) {
    return json({ ok: true, connected: true, location: String(locs[0].name ?? ""), locations: locs.length });
  }

  if (body.act === "pull") {
    if (!admin) return json({ ok: false, error: "Owner or admin only." }, 403);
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
    await db.from("settings").upsert({ key: "efc", value: { location: String(locs[0].name ?? ""), last_pull: new Date().toISOString(), members: count ?? 0 } });
    return json({ ok: true, more: false, members: count ?? 0 });
  }

  // the last few weeks of class bookings: which class each member really goes to (read only)
  if (body.act === "bookings") {
    if (!admin) return json({ ok: false, error: "Owner or admin only." }, 403);
    const days = Math.min(42, Math.max(1, Number(body.days) || 28)), started = new Date().toISOString(), t0 = Date.now();
    const dates = Array.from({ length: days + 7 }, (_, i) => new Date(Date.now() + (7 - i) * 864e5).toISOString().slice(0, 10)); // next week too
    let got = 0, bad = 0;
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
      for (let j = 0; j < rows.length; j += 500) { const { error } = await db.from("efc_bookings").upsert(rows.slice(j, j + 500)); if (error) return json({ ok: false, error: error.message }); }
      got += rows.length;
    }
    return json({ ok: true, got, days: dates.length, bad });
  }

  if (body.act === "sessions") {
    const from = body.from ?? new Date().toISOString().slice(0, 10), to = body.to ?? from;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json({ ok: false, error: "Dates must be YYYY-MM-DD." }, 400);
    const r = await efcGet(key, `${L}/calendar/sessions?dateFrom=${from}&dateTo=${to}`);
    return json({ ok: r.code === 200, sessions: r.body ?? [], code: r.code });
  }

  return json({ ok: false, error: "Unknown request." }, 400);
});
