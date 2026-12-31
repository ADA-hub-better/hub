// Ascendance Hub: a family's own EFC payment link (30 Dec 2026, Tate), made the way AMA OS makes them (its _shared/efcjoin.ts).
//  - POST {t}: the joining page, once the form is signed. The token is the only thing taken from the page: the amounts, the package and who it is
//    for come from the database (pay_link_claim, 0073), which also says when the office sets it up instead.
//  - POST {act:"state", t}: the joining page, while EFC's page is open: has EFC finished their sign-up? (pay_link_state, 0090)
//  - POST {act:"tick", cron}: the database timer. Families who paid after shutting the page, and children to enrol in EFC (0096, enrol.ts).
//  - POST {act:"packages"} (staff who can see Settings, EFC): what the studio sells in EFC, to match to the hub's memberships.
// The joining fee goes in the first payment, or is EFC's sign-up fee, paid on the spot, when they start more than 2 weeks away (0100). EFC's own send is never used: the page shows the link.
// Needs a key (EFC_KEY) that may read members and packages, and add members, notes and sign-ups.
import { catalog, type Cat, enrolChild } from "./enrol.ts";
const BASES = ["https://api.efcaquila.com/version/1", "https://api.efcaquila.net/version/1"]; // a key works on one of them
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), low = (v: unknown) => s(v).toLowerCase();
const list = (b: unknown): Row[] => Array.isArray(b) ? b : (["records", "items", "packages", "members", "data"].map((k) => (b as Row | null)?.[k]).find(Array.isArray) as Row[] | undefined) ?? [];

const seen = new Map<string, number>(); // the page asks every few seconds, so EFC is asked at most once every 4 for each family

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, key = Deno.env.get("EFC_KEY") ?? "";
  const rpc = async (fn: string, args: Row, auth = `Bearer ${service}`) => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: auth === `Bearer ${service}` ? service : anon, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`${fn} ${r.status}`); const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  let base = "", at = "";
  const efc = async (method: string, path: string, body?: Row) => {
    const r = await fetch((base || BASES[0]) + path, { method, headers: { "X-API-KEY": key, Accept: "application/json", ...(body ? { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
    const t = await r.text(); let j: unknown = null; try { j = JSON.parse(t); } catch { /* not json */ } return { code: r.status, body: j, text: t.slice(0, 160) };
  };
  const find = async () => {
    if (!key) throw new Error("No EFC key.");
    for (const b of BASES) { base = b; const r = await efc("GET", "/identity"), l = ((r.body as { locations?: Row[] } | null)?.locations ?? [])[0]; if (r.code === 200 && l) { at = "/locations/" + encodeURIComponent(s(l.id ?? l.locationId)); return; } }
    throw new Error("EFC did not accept the key.");
  };
  const b = (await req.json().catch(() => ({}))) as Row;

  if (b.act === "packages") {
    try {
      if (await rpc("can_do", { p_do: "settings.efc", p_level: "read" }, req.headers.get("Authorization") || `Bearer ${anon}`) !== true) return json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Staff access." }, 403);
      await find(); const r = await efc("GET", at + "/packages");
      if (r.code !== 200) return json({ ok: false, error: r.code === 401 || r.code === 403 ? "The EFC key isn't allowed to see packages. Give it that access in EFC, then try again." : `EFC answered ${r.code}.` });
      return json({ ok: true, packages: list(r.body).map((p) => ({ id: low(p.id ?? p.packageId), name: s(p.name ?? p.title ?? p.description) })).filter((p) => p.id && p.name) });
    } catch (e) { return json({ ok: false, error: (e as Error).message }); }
  }

  if (b.act === "state") {
    try {
      const c = await rpc("pay_link_state", { p_token: s(b.t) }) as Row; if (c.paid === true) return json({ ok: true, state: "complete" }); if (!c.member) return json({ ok: true, state: "none" });
      const m = s(c.member), now = Date.now(); if (now - (seen.get(m) ?? 0) < 4000) return json({ ok: true, state: "waiting" }); if (seen.size > 500) seen.clear(); seen.set(m, now);
      await find(); const r = await efc("GET", `${at}/members/${encodeURIComponent(m)}/sign-up`), st = r.code === 200 ? low((r.body as Row | null)?.state) : "";
      if (st !== "complete") return json({ ok: true, state: "waiting" }); await rpc("pay_link_state", { p_token: s(b.t), p_paid: true }); return json({ ok: true, state: "complete" });
    } catch (e) { console.log("paylink state " + (e as Error).message); return json({ ok: true, state: "waiting" }); }
  }

  if (b.act === "tick") {
    if (!b.cron || await rpc("cron_ok", { p: s(b.cron) }).catch(() => false) !== true) return json({ ok: false }, 403);
    const jobs = await rpc("efc_enrol_next", {}) as Row[], res: Row[] = []; if (!jobs.length) return json({ ok: true, res });
    const t0 = Date.now(); let cat: Cat | null = null; await find();
    for (const j of jobs) {
      try {
        if (j.check) { const r = await efc("GET", `${at}/members/${encodeURIComponent(s(j.member))}/sign-up`); if (r.code === 200 && low((r.body as Row | null)?.state) === "complete") { await rpc("pay_link_state", { p_token: s(j.token), p_paid: true }); res.push({ id: j.id, paid: true }); } continue; }
        cat ??= await catalog(efc, at);
        for (const k of j.kids as Row[]) { if (Date.now() - t0 > 45000) break; const x = await enrolChild(efc, at, cat, j, k); await rpc("efc_enrol_done", { p_join: j.id, p_kid: k.id, p: x }); res.push({ id: j.id, ok: x.ok === true }); }
      } catch (e) { console.log("paylink tick " + (e as Error).message); }
    }
    return json({ ok: true, res });
  }

  let id = "", member = "";
  try {
    const c = await rpc("pay_link_claim", { p_token: s(b.t) }) as Row;
    if (c.url) return json({ ok: true, url: c.url });
    if (!c.id) return json({ ok: true, url: null, wait: c.wait === true });
    id = s(c.id); member = s(c.member); const k = c.child as Row, p = c.parent as Row; await find();
    if (!member) { // the child already in EFC under this mobile and name, else a new record with the parent as the contact
      const q = await efc("GET", `${at}/members/query?telephone=${encodeURIComponent(s(p.mobile))}&pageSize=20`); if (q.code !== 200) throw new Error(`EFC member search ${q.code} ${q.text}`);
      const hit = list(q.body).find((m) => low(m.firstName) === low(k.first) && low(m.lastName) === low(k.last)); member = s(hit?.id ?? hit?.memberId);
      if (!member) {
        const r = await efc("POST", at + "/members", { firstName: k.first, lastName: k.last, ...(k.dob ? { dateOfBirth: k.dob } : {}), email: p.email, telephoneMobile: p.mobile, contactFirstName: p.first, contactLastName: p.last });
        member = s((r.body as Row | null)?.id ?? (r.body as Row | null)?.memberId); if (r.code >= 300 || !member) throw new Error(`EFC add member ${r.code} ${r.text}`);
      }
      await rpc("pay_link_save", { p_id: id, p_member: member });
    }
    const M = `${at}/members/${encodeURIComponent(member)}`;
    const r = await efc("POST", M + "/sign-up", { packageId: c.package, signUpFee: Number(c.sign_fee) || 0, firstPaymentDate: c.first_on, firstPaymentAmount: c.first_pay, followingPaymentAmount: c.weekly }), got = (r.body ?? {}) as Row, link = s(got.url);
    if (r.code >= 300 || !/^https:\/\/[^\s"<>]+$/.test(link)) throw new Error(`EFC sign-up ${r.code} ${r.text}`);
    await rpc("pay_link_save", { p_id: id, p_member: member, p_url: link, p_until: Number.isNaN(Date.parse(s(got.expiresAt))) ? null : got.expiresAt });
    try { const n = await efc("POST", M + "/notes", { content: c.note }); if (n.code === 400 || n.code === 422) await efc("POST", M + "/notes", { text: c.note }); } catch { /* the link matters more than the note */ }
    return json({ ok: true, url: link, sign_fee: Number(c.sign_fee) || 0, first_pay: c.first_pay, first_on: c.first_on, weekly: c.weekly });
  } catch (e) { // the family sees "we'll be in touch", and the office still has its to-do
    const error = (e as Error).message; console.log("paylink " + error); if (id) await rpc("pay_link_save", { p_id: id, p_member: member || null, p_error: error }).catch(() => null);
    return json({ ok: true, url: null });
  }
});
