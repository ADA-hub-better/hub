// Ascendance Hub: the roster's bridge to Deputy.
//  - status: is it connected, and as whom.   - sync: staff names, titles, training, areas, hourly rates, approved leave and times people can't work; and shifts published over there.
//  - away: only the leave, times people can't work, titles and training, for anyone who builds the roster; asked of Deputy at most every 10 minutes (1 just before submitting).
//  - push: a week's approved shifts into Deputy, not published.   - publish: publish them in Deputy, then in the hub.
// Secrets (Supabase, Edge Functions, Secrets): DEPUTY_HOST, such as yourstudio.au.deputy.com, and DEPUTY_TOKEN. Never in the site or this repository.
// Only someone who may review the roster can call the rest. Hourly rates go straight into staff_pay, which only people with roster.money can read, and are never sent back or logged.
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { noteEvent, shiftNote } from "./note.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const s = (v: unknown) => String(v ?? "");
const HOST = s(Deno.env.get("DEPUTY_HOST")).trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase(), TOKEN = s(Deno.env.get("DEPUTY_TOKEN")).trim();
const good = /^[a-z0-9-]+\.[a-z]{2}\.deputy\.com$/.test(HOST);

async function dep(path: string, body?: unknown) {
  const r = await fetch(`https://${HOST}/api/v1${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const t = await r.text(); let j: Row | null = null; try { j = JSON.parse(t); } catch { /* not json */ }
  if (r.status === 401 || r.status === 403) throw new Error("Deputy refused the key. It may have been changed or removed.");
  if (!r.ok) throw Object.assign(new Error(`Deputy said no (${r.status}): ${s(j?.error?.message || "no reason given").slice(0, 160)}`), { code: r.status });
  return j;
}
/** Every record that matches, 500 at a time. */
async function all(what: string, search: Row = {}) {
  const out: Row[] = [];
  for (let start = 0; start < 20000; start += 500) { const page = ((await dep(`/resource/${what}/QUERY`, { search, sort: { Id: "asc" }, start, max: 500 })) ?? []) as Row[]; out.push(...page); if (page.length < 500) break; }
  return [...new Map(out.map((r) => [r.Id, r])).values()];
}
const must = async <T>(p: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

// Sydney clock time to a moment, right across daylight saving
const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const local = (ms: number) => { const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const unix = (date: string, time: string) => { const want = Date.parse(`${date}T${time.slice(0, 5)}:00Z`); let t = want; for (let i = 0; i < 2; i++) { const l = local(t); t += want - Date.parse(`${l.date}T${l.time}:00Z`); } return t / 1000; };
const plus = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** Approved leave and times people can't work, from this week for 10 weeks, one row a day. New rows go in before old ones go, so there is never a moment with none. */
async function leave(db: SupabaseClient, link: Map<number, string>) {
  const today = local(Date.now()).date, from = plus(today, -7), to = plus(today, 70), a0 = unix(from, "00:00"), a1 = unix(to, "23:59"), away: Row[] = [], seen = new Date().toISOString();
  const days = (id: string, kind: string, emp: unknown, start: number, end: number, whole: boolean) => {
    const who = link.get(Number(emp)); if (!who || !(end > start)) return; const a = local(start * 1000), b = local(end * 1000 - 1000);
    for (let d = a.date < from ? from : a.date, n = 0; d <= b.date && d <= to && n < 120; d = plus(d, 1), n++) { const st = whole || d > a.date || a.time === "00:00" ? null : a.time, en = whole || d < b.date || b.time === "23:59" || b.time === "23:58" ? null : local(end * 1000).time; away.push({ id: `${id}-${d}`, staff_id: who, date: d, kind, seen, start_time: st === null && en === null ? null : st ?? "00:00", end_time: st === null && en === null ? null : en ?? "23:59" }); }
  };
  // Leave: 1 approved, 4 dates approved, 5 pay approved (0 is waiting, 2 declined, 3 cancelled)
  for (const l of await all("Leave", { s1: { field: "DateEnd", type: "ge", data: from } })) if ([1, 4, 5].includes(Number(l.Status))) {
    const part = l.AllDay === false && Number(l.End) > Number(l.Start), a = s(l.DateStart).slice(0, 10), b = s(l.DateEnd).slice(0, 10);
    if (part) days("l" + l.Id, "leave", l.Employee, Number(l.Start), Number(l.End), false); else if (a && b) days("l" + l.Id, "leave", l.Employee, unix(a, "00:00"), unix(b, "23:59"), true);
  }
  for (const u of await all("EmployeeAvailability", { s1: { field: "StartTime", type: "le", data: a1 }, s2: { field: "EndTime", type: "ge", data: a0 } })) days("u" + u.Id, "unavailable", u.Employee, Number(u.StartTime), Number(u.EndTime), false);
  for (let i = 0; i < away.length; i += 500) await must(db.from("deputy_away").upsert(away.slice(i, i + 500)));
  await must(db.from("deputy_away").delete().lt("seen", seen)); await must(db.from("settings").upsert({ key: "roster_away", value: { at: seen } }));
  return away.length;
}
/** Titles, by Deputy person. The job title, or the position typed on their profile. Only these are asked for. */
async function titles() {
  const out = new Map<number, string>(); let cursor = "", shape = "";
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`https://${HOST}/api/management/v2/employees?fieldMask=id,jobTitle,position${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" }, redirect: "manual" });
    if (!r.ok) { await r.body?.cancel(); throw new Error(`titles ${r.status}`); }
    const j = await r.json() as Row, l = (Array.isArray(j) ? j : Object.values(j ?? {}).find(Array.isArray)) as Row[] | undefined; if (!l) throw new Error("titles: no list in " + Object.keys(j ?? {}).join().slice(0, 80));
    for (const x of l) { const e = (x?.data && typeof x.data === "object" ? x.data : x) as Row, t = s(e.jobTitle?.name ?? (typeof e.jobTitle === "string" ? e.jobTitle : "")).trim() || s(typeof e.position === "string" ? e.position : e.position?.name).trim(); let id = Number(e.id ?? e.Id ?? x.id) || 0; if (!id) try { id = Number(atob(s(e.id ?? x.id)).split(":").pop()) || 0; } catch { /* not that kind */ } if (id) out.set(id, t.slice(0, 80)); if (!shape) shape = Object.entries(e).map(([k, v]) => `${k}:${v === null ? "null" : typeof v === "object" ? "{" + Object.keys(v as Row).join() + "}" : typeof v}`).join(" ").slice(0, 300); }
    const next = s(j.nextCursor ?? j.pagination?.nextCursor ?? j.meta?.nextCursor); if (!next || next === cursor) break; cursor = next;
  }
  if (![...out.values()].some(Boolean)) throw new Error(`titles: ${out.size} people, none with one. Fields: ${shape || "none"}`); // field names only, never what is in them
  return out;
}
/** What each person is trained in and still holds, by name only: never the certificate, dates or comments. */
async function trained() {
  const name = new Map((await all("TrainingModule")).map((m) => [Number(m.Id), s(m.Title).trim().slice(0, 80)])), out = new Map<number, string[]>(), today = local(Date.now()).date;
  for (const r of await all("TrainingRecord")) { const n = name.get(Number(r.Module)), k = Number(r.Employee), end = s(r.ExpiryDate).slice(0, 10); if (n && r.Active !== false && !(end > "1971" && end < today)) out.set(k, [...new Set([...(out.get(k) ?? []), n])].sort()); }
  return out;
}
/** Each person has one title in Deputy, and their other roles are under training: together, who the roster offers for classes, events and the rest. Either is left as it was if Deputy won't say. */
async function teams(db: SupabaseClient) {
  const ask = async <T>(p: Promise<T>) => { try { return await p; } catch (e) { console.log("deputy teams " + s((e as Error).message).slice(0, 400)); return null; } };
  const known = (await must(db.from("deputy_people").select("deputy_id, name, role, training"))) as Row[], [t, tr] = [await ask(titles()), await ask(trained())]; if (!known.length || (!t && !tr)) return;
  const rows = known.map((p) => { const k = Number(p.deputy_id); return { deputy_id: k, name: p.name, role: t ? t.get(k) || null : p.role, training: tr ? tr.get(k) ?? [] : p.training }; });
  await ask(must(db.from("deputy_people").upsert(rows)) as Promise<unknown>);
}
async function fresh(db: SupabaseClient, soon: boolean) {
  const at = Date.parse(s(((await must(db.from("settings").select("value").eq("key", "roster_away").maybeSingle())) as Row | null)?.value?.at)) || 0; if (Date.now() - at < (soon ? 1 : 10) * 6e4) return { ok: true, new: false };
  const ppl = (await must(db.from("deputy_people").select("deputy_id, staff_id").not("staff_id", "is", null))) as Row[]; if (!ppl.length) return { ok: true, new: false };
  await leave(db, new Map(ppl.map((p) => [Number(p.deputy_id), s(p.staff_id)]))); if (!soon) await teams(db); return { ok: true, new: true };
}

async function sync(db: SupabaseClient, user: SupabaseClient) {
  const staff = (await must(db.from("staff").select("id, name, email, mobile").eq("on_roster", true))) as Row[];
  const [emps, units] = [await all("Employee"), await all("OperationalUnit")];
  const contacts = new Map((await all("Contact")).map((c) => [c.Id, c])), old = new Map(((await must(db.from("deputy_people").select("deputy_id, staff_id"))) as Row[]).map((p) => [Number(p.deputy_id), p.staff_id]));
  const d9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9), low = (v: unknown) => s(v).trim().toLowerCase(), taken = new Set([...old.values()].filter(Boolean)), now = new Date().toISOString();
  const rows = emps.map((e) => { // linked by email, then mobile, then full name; a link made by hand is never changed
    const c = contacts.get(e.Contact) ?? {}, mail = [c.Email, c.Email1, c.Email2].map(low).filter(Boolean), mob = [c.Mobile, c.Phone1].map(d9).filter((x) => x.length === 9), free = staff.filter((p) => !taken.has(p.id));
    let id = old.get(Number(e.Id)) ?? null;
    if (!old.has(Number(e.Id)) && e.Active) { const hit = [free.filter((p) => mail.includes(low(p.email))), free.filter((p) => p.mobile && mob.includes(d9(p.mobile))), free.filter((p) => low(p.name) === low(e.DisplayName))].find((x) => x.length === 1); if (hit) { id = hit[0].id; taken.add(id); } }
    return { deputy_id: e.Id, name: s(e.DisplayName) || "No name", active: !!e.Active, staff_id: id, pulled_at: now };
  });
  if (rows.length) await must(db.from("deputy_people").upsert(rows));
  const link = new Map(rows.filter((r) => r.staff_id).map((r) => [Number(r.deputy_id), r.staff_id as string]));
  const away = await leave(db, link); await teams(db);
  // approved here, then published in Deputy itself: published here too
  const wait = (await must(db.from("shifts").select("id, deputy_id").eq("status", "approved").is("replaces", null).not("deputy_id", "is", null))) as Row[];
  if (wait.length) { const live = new Set((await all("Roster", { s1: { field: "Id", type: "in", data: wait.map((x) => x.deputy_id) } })).filter((r) => r.Published).map((r) => Number(r.Id))), ids = wait.filter((x) => live.has(Number(x.deputy_id))).map((x) => x.id); if (ids.length) await must(user.rpc("roster_publish", { p_ids: ids })); }
  const areas = units.filter((u) => u.Active !== false).map((u) => ({ id: u.Id, name: s(u.OperationalUnitName) })), had = ((await must(db.from("settings").select("value").eq("key", "roster").maybeSingle())) as Row | null)?.value ?? {};
  const one = areas.length === 1 ? areas[0].id : null, keep = (id: unknown) => areas.some((a) => a.id === id) ? id : one;
  await must(db.from("settings").upsert({ key: "roster", value: { ...had, areas, area_class: keep(had.area_class), area_other: keep(had.area_other), synced_at: now } }));
  // last, so that a key that may not see pay still brings in everything else
  let rates = 0, pay_error = false; try { rates = await pay(db, link); } catch (e) { pay_error = true; console.log("deputy pay " + s((e as Error).message).slice(0, 120)); }
  return { ok: true, people: rows.filter((r) => r.active).length, areas: areas.length, away, rates, pay_error };
}

/** Each linked person's ordinary hourly rate, from Deputy into staff_pay. Their agreement's own rate if it has one, otherwise the base rate of the pay rate it uses. */
async function pay(db: SupabaseClient, link: Map<number, string>) {
  const now = Date.now(), at = (a: Row) => Date.parse(s(a.StartDate)) || 0, cur = new Map<number, Row>();
  for (const a of await all("EmployeeAgreement", { s1: { field: "Active", type: "eq", data: true } })) { // the newest one that has started
    if (a.Active === false || at(a) > now || (a.EndDate && Date.parse(s(a.EndDate)) < now)) continue;
    const k = Number(a.EmployeeId), b = cur.get(k); if (!b || at(a) > at(b) || (at(a) === at(b) && Number(a.Id) > Number(b.Id))) cur.set(k, a);
  }
  const ref = (v: unknown) => Number(v && typeof v === "object" ? (v as Row).Id : v) || 0;
  const base = [...cur.values()].some((a) => !(Number(a.BaseRate) > 0)) ? new Map((await all("EmploymentContract")).map((c) => [Number(c.Id), ref(c.BasePayRule)])) : new Map<number, number>();
  const ids = [...new Set(base.values())].filter(Boolean), rule = new Map((ids.length ? await all("PayRules", { s1: { field: "Id", type: "in", data: ids } }) : []).map((r) => [Number(r.Id), Number(r.HourlyRate) || 0]));
  const rows: Row[] = [], none: string[] = [], stamp = new Date().toISOString();
  for (const [emp, staff_id] of link) { const a = cur.get(emp), n = Math.round((Number(a?.BaseRate) || rule.get(base.get(ref(a?.Contract)) ?? 0) || 0) * 100) / 100; if (n > 0 && n <= 1000) rows.push({ staff_id, hourly: n, updated_at: stamp }); else none.push(staff_id); }
  if (rows.length) await must(db.from("staff_pay").upsert(rows)); if (none.length) await must(db.from("staff_pay").delete().in("staff_id", none));
  return rows.length;
}

/** One shift into Deputy. Gives back its id there. */
async function put(x: Row, id: number | null, emp: number, area: number, note: string, live: boolean) {
  const start = unix(x.date, x.start_time), end = unix(x.date, x.end_time); let cur: Row | null = null;
  if (id) { try { cur = await dep(`/resource/Roster/${id}`); } catch (e) { if ((e as { code?: number }).code !== 404) throw e; } }
  // sent before but the answer was lost: use that one instead of making a second
  if (!cur) cur = (await all("Roster", { s1: { field: "Employee", type: "eq", data: emp }, s2: { field: "StartTime", type: "eq", data: start } })).find((r) => Number(r.EndTime) === end) ?? null;
  if (cur?.MatchedByTimesheet && Number(cur.Employee) !== emp) throw new Error("Someone has already clocked on to this shift in Deputy, so the person can't be changed there");
  const r = await dep("/supervise/roster", { ...(cur ? { intRosterId: cur.Id } : {}), intStartTimestamp: start, intEndTimestamp: end, intRosterEmployee: emp, intOpunitId: area, intMealbreakMinute: x.break_min || 0, strComment: note, blnPublish: live ? 1 : 0, blnForceOverwrite: 0 });
  let got = Number(r?.Id ?? cur?.Id) || 0;
  if (!got) got = Number((await all("Roster", { s1: { field: "Employee", type: "eq", data: emp }, s2: { field: "StartTime", type: "eq", data: start } })).find((q) => Number(q.EndTime) === end)?.Id) || 0;
  if (!got) throw new Error("Deputy didn't confirm the shift");
  return got;
}

// Which Deputy area a shift belongs in. The one picked in Set up, or the one whose name fits. The same rule is in site/app.js (RO_AREAS, roArea).
const AREAS: Record<string, [string, RegExp]> = { class: ["area_class", /teach|class|instruct|coach/i], event: ["area_event", /part(y|ies)|event|night out|open day/i], holiday: ["area_holiday", /holiday|camp/i], show: ["area_show", /concert|grading|exam/i], other: ["area_other", /admin|office|reception|desk|enrol/i] };
const EV: Record<string, string> = { camp: "holiday", workshop: "holiday", concert: "show", exam: "show", competition: "show", rehearsal: "show", staff: "other" };
const areaOf = (cfg: Row, k: string) => { const l = (cfg.areas ?? []) as Row[], hit = l.filter((a) => AREAS[k][1].test(a.name)); return Number(cfg[AREAS[k][0]] || (l.length === 1 ? l[0].id : hit.length === 1 ? hit[0].id : 0)) || 0; };

const hm = (t: unknown) => s(t).slice(0, 5), later = (t: unknown) => { const [h, m] = hm(t).split(":").map(Number), e = Math.min(1439, h * 60 + m + 120); return `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`; }; // a party has no end time: two hours

async function send(db: SupabaseClient, user: SupabaseClient, week: string, live: boolean) {
  const today = local(Date.now()).date, inWeek = (await must(db.from("shifts").select("*").gte("date", week).lte("date", plus(week, 6)).in("status", ["approved", "published"]))) as Row[];
  const cfg = ((await must(db.from("settings").select("value").eq("key", "roster").maybeSingle())) as Row | null)?.value ?? {};
  const people = new Map(((await must(db.from("deputy_people").select("deputy_id, staff_id, active").not("staff_id", "is", null))) as Row[]).filter((p) => p.active).map((p) => [p.staff_id, Number(p.deputy_id)]));
  const cls = new Map(((await must(db.from("classes").select("id, name, start_time, end_time"))) as Row[]).map((c) => [c.id, c]));
  const evIds = [...new Set(inWeek.flatMap((x) => x.event_ids ?? []))], ev = new Map<string, Row>();
  if (evIds.length) { // events, parties (no family name goes to Deputy) and calendar dates
    for (const e of (await must(db.from("events").select("id, name, kind, date").in("id", evIds))) as Row[]) ev.set(e.id, { name: noteEvent(e.name, e.kind), area: EV[e.kind] ?? "event", date: e.date, times: [] });
    for (const g of (await must(db.from("event_groups").select("event_id, date, start_time, end_time").in("event_id", evIds).not("start_time", "is", null).not("end_time", "is", null))) as Row[]) ev.get(g.event_id)?.times.push([g.date ?? ev.get(g.event_id)!.date, hm(g.start_time), hm(g.end_time)]);
    for (const e of (await must(db.from("parties").select("id, date, start_time").in("id", evIds))) as Row[]) ev.set(e.id, { name: "Birthday party", area: "event", times: e.start_time ? [[e.date, hm(e.start_time), later(e.start_time)]] : [] });
    for (const e of (await must(db.from("calendar_items").select("id, title, kind, start_time, end_time").in("id", evIds))) as Row[]) ev.set(e.id, { name: noteEvent(e.title, e.kind), area: EV[e.kind] ?? "event", times: e.start_time ? [[null, hm(e.start_time), e.end_time ? hm(e.end_time) : later(e.start_time)]] : [] });
  }
  const was = new Map<string, Row>(); const ids = inWeek.map((x) => x.replaces).filter(Boolean); if (ids.length) for (const o of (await must(db.from("shifts").select("id, deputy_id, status").in("id", ids))) as Row[]) was.set(o.id, o);
  const done: string[] = [], failed: Row[] = []; let sent = 0;
  for (const x of inWeek) {
    const old = x.replaces ? was.get(x.replaces) : null;
    // already published here, but Deputy doesn't have it (or has an older version): the clock-in tablet changed it, or Deputy was connected later
    const catchUp = x.status === "published" && !x.deputy_at && x.date >= today;
    if (x.status === "published" && !catchUp) continue;
    if (x.status === "approved" && !live && (x.deputy_at || x.replaces)) continue; // changes to a live shift wait for Publish, so staff aren't left without one
    try {
      let id: number | null = x.deputy_id ?? old?.deputy_id ?? null;
      if (x.removing) { if (id) { let r: Row | null = null; try { r = await dep(`/resource/Roster/${id}`); } catch (e) { if ((e as { code?: number }).code !== 404) throw e; } if (r?.MatchedByTimesheet) throw new Error("Someone has already clocked on to this shift in Deputy, so it can't be removed there"); if (r) await dep("/supervise/roster/discard", { intRosterArray: [Number(id)] }); } }
      else {
        const emp = people.get(x.staff_id), evs = (x.event_ids ?? []).map((i: string) => ev.get(i)).filter(Boolean) as Row[], own = Number(((cfg.areas ?? []) as Row[]).find((a) => Number(a.id) === Number(x.deputy_area))?.id) || 0, area = own || areaOf(cfg, x.class_ids.length ? "class" : evs[0]?.area ?? (x.event_ids?.length ? "event" : "other")); if (!emp) throw new Error("not linked to a person in Deputy"); if (!area) throw new Error("No Deputy area fits this shift. Pick one on the shift, or in Roster, Set up");
        const a = hm(x.start_time), b = hm(x.end_time), at = (e: Row) => (e.times as string[][]).filter(([d, p, q]) => (!d || d === x.date) && p < b && a < q);
        const jobs = [...x.class_ids.map((c: string) => cls.get(c)).filter(Boolean).map((c: Row) => ({ name: c.name, start: hm(c.start_time), end: hm(c.end_time) })), ...evs.map((e) => { const l = at(e); return { name: e.name, ev: true, start: l.map((v) => v[1]).sort()[0], end: l.map((v) => v[2]).sort().pop() }; })];
        const note = shiftNote({ date: x.date, start: a, end: b, jobs, what: ((cfg.areas ?? []) as Row[]).find((v) => Number(v.id) === area)?.name, note: x.note }, cfg.notes).slice(0, 2000);
        id = await put(x, id, emp, area, note, live || catchUp);
      }
      await must(db.from("shifts").update({ deputy_id: x.removing ? null : id, deputy_at: new Date().toISOString(), deputy_error: null }).eq("id", x.id)); sent++; if (x.status === "approved") done.push(x.id);
    } catch (e) { const error = e instanceof Error ? e.message : String(e); failed.push({ id: x.id, error }); await db.from("shifts").update({ deputy_error: error.slice(0, 300) }).eq("id", x.id); if (/refused the key/.test(error)) break; }
  }
  if (live && done.length) await must(user.rpc("roster_publish", { p_ids: done }));
  return { ok: true, sent, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const body = (await req.json().catch(() => ({}))) as Row, can = async (p_do: string) => (await user.rpc("can_do", { p_do, p_level: "write" })).data === true;
  if (!(await can("roster.review")) && !(body.act === "away" && ((await can("roster.shifts")) || (await can("roster.submit"))))) return json({ error: "Your permissions don't include Deputy." }, 403);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (!TOKEN || !HOST) return json({ ok: true, connected: false });
    if (!good) return json({ ok: true, connected: false, error: "DEPUTY_HOST should look like yourstudio.au.deputy.com." });
    if (body.act === "status") { try { const me = await dep("/me"); return json({ ok: true, connected: true, as: s(me?.Name) }); } catch (e) { return json({ ok: true, connected: false, error: (e as Error).message }); } }
    if (body.act === "away") return json(await fresh(db, body.soon === true));
    if (body.act === "sync") return json(await sync(db, user));
    if (body.act === "push" || body.act === "publish") { if (!/^\d{4}-\d\d-\d\d$/.test(s(body.week))) return json({ error: "Which week?" }, 400); return json(await send(db, user, body.week, body.act === "publish")); }
    return json({ error: "Unknown request." }, 400);
  } catch (e) { console.log("deputy " + s((e as Error).message).slice(0, 200)); return json({ error: (e as Error).message }, 500); }
});
