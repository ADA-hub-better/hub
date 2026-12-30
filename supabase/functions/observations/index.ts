// Ascendance Hub: one child's observations from EFC Aquila, read when staff open their profile, and new ones added there (act: "add"). The text is never kept here.
// Which EFC member to ask about comes from the hub's own student record, never from the browser.
// EFC names the hub's key as the author, so each one added here is signed with the staff member's name, and the signature is read back as the author.
// Needs the EFC role observationsRead on the key (EFC_KEY), and observationsWrite to add. Kept apart from the efc function, which syncs attendance.
import { createClient } from "jsr:@supabase/supabase-js@2";
const BASES = ["https://api.efcaquila.com/version/1", "https://api.efcaquila.net/version/1"]; // a key works on one of them, the same as in the efc function
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const link = (v: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(String(v ?? "")) ? String(v) : null);
let base = "", loc = "";
const SIGNED = /\n\n— ([^\n]{1,80})$/;
/** Only what the profile shows: a class observation names other children by id, and those stay here. */
function show(o: Row) {
  const text = o.content ? String(o.content).replace(/\r/g, "") : "", a = (o.author ?? {}) as Row, sign = a.kind === "school" ? text.match(SIGNED) : null;
  return {
    id: String(o.id), text: sign ? text.replace(SIGNED, "") : text, at: o.createdOn ?? null, shared: !!o.published, group: ((o.memberIds as unknown[] | null) ?? []).length > 1,
    by: sign ? sign[1] : a.name ?? null, family: a.kind === "member",
    media: ((o.media as Row[] | null) ?? []).filter((m) => m.state === "ready" && link(m.url)).map((m) => ({ kind: m.kind, url: link(m.url), thumb: link(m.thumbnailUrl) })),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const noAccess = () => json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Staff access." }, 403);
  if (!(await user.rpc("can_do", { p_do: "families.observations", p_level: "read" })).data) return noAccess();
  const body = (await req.json().catch(() => ({}))) as Row, add = body.act === "add", share = body.share === true, text = String(body.text ?? "").replace(/\r/g, "").trim();
  if (add) {
    if (!(await user.rpc("can_do", { p_do: "families.observations", p_level: "write" })).data) return noAccess();
    if (share && !(await user.rpc("can_do", { p_do: "families.sharing", p_level: "write" })).data) return noAccess();
    if (!text) return json({ ok: false, error: "Write the observation first." }, 400);
    if (text.length > 3800) return json({ ok: false, error: "Keep it under 3,800 characters." }, 400);
    if (!/^[0-9a-f-]{36}$/.test(String(body.key))) return json({ ok: false, error: "Close this and try again." }, 400);
  }
  const key = Deno.env.get("EFC_KEY");
  if (!key) return json({ ok: false, error: "EFC isn't connected. See Settings, EFC." });
  const get = async (path: string, at = base, post?: { key: string; body: Row }) => {
    const r = await fetch(at + path, { method: post ? "POST" : "GET", headers: { "X-API-KEY": key, Accept: "application/json", ...(post ? { "Content-Type": "application/json", "Idempotency-Key": post.key } : {}) }, body: post ? JSON.stringify(post.body) : undefined, signal: AbortSignal.timeout(15000) });
    return { code: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { data: s } = await db.from("students").select("id, efc_id").eq("id", String(body.id ?? "")).maybeSingle();
    if (!s) return json({ ok: false, error: "Student not found." }, 404);
    if (!s.efc_id) return add ? json({ ok: false, error: "This child isn't linked to EFC yet." }) : json({ ok: true, linked: false, list: [] });
    if (!loc) {
      let code = 0;
      for (const b of BASES) {
        const r = await get("/identity", b), l = ((r.body as { locations?: Row[] } | null)?.locations ?? [])[0]; code = r.code;
        if (r.code === 200 && l) { base = b; loc = String(l.id ?? l.locationId ?? ""); break; }
        if (![401, 403, 404].includes(r.code)) break; // only a refused key is worth trying on the other address
      }
      if (!loc) return json({ ok: false, error: `EFC did not accept the key (answer ${code}).` });
    }
    if (add) {
      const { data: me } = await user.rpc("my_staff_id"), { data: st } = await db.from("staff").select("name").eq("id", String(me)).maybeSingle();
      const who = String(st?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80); if (!who) return noAccess();
      // the same key for the same form: pressing Save again after a slow answer can't add it twice
      const r = await get(`/locations/${encodeURIComponent(loc)}/observations`, base, { key: String(body.key), body: { memberIds: [s.efc_id], content: `${text}\n\n— ${who}`, published: share } });
      if (r.code === 403) return json({ ok: false, error: "The EFC key isn't allowed to add observations yet. It needs the observationsWrite role in EFC. Nothing was saved." });
      if (r.code === 409) return json({ ok: false, error: "EFC wouldn't add it: this child may be archived there, or it is still saving. Check the list before you try again." });
      if (r.code === 422) return json({ ok: false, error: "An earlier try may have saved. Check the list before you add it again." });
      const o = Array.isArray(r.body) ? (r.body as Row[])[0] : null;
      if (r.code >= 300 || !o) return json({ ok: false, error: r.code >= 500 || r.code < 300 ? "EFC didn't confirm it saved. Press Save again: it won't be added twice." : `EFC wouldn't save it (answer ${r.code}).` });
      await db.from("audit").insert({ by: me, action: "observation_added", detail: { student: s.id, observation: String(o.id), shared: !!o.published } });
      return json({ ok: true, item: show(o), auto: !!o.published && !share });
    }
    const r = await get(`/locations/${encodeURIComponent(loc)}/members/${encodeURIComponent(s.efc_id)}/observations?limit=200`);
    if (r.code === 403) return json({ ok: false, needs_role: true, error: "The EFC key isn't allowed to read observations yet. It needs the observationsRead role in EFC." });
    if (r.code !== 200 || !Array.isArray(r.body)) return json({ ok: false, error: `EFC couldn't give the observations just now (answer ${r.code}).` });
    const list = (r.body as Row[]).map(show);
    return json({ ok: true, linked: true, list, capped: list.length === 200 });
  } catch (e) { if (add) return json({ ok: false, error: "EFC didn't confirm it saved. Press Save again: it won't be added twice." }); return json({ ok: false, error: (e as Error)?.name === "TimeoutError" ? "EFC took too long to answer." : "Couldn't reach EFC just now." }); }
});
