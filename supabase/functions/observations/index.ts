// Ascendance Hub: one child's observations from EFC Aquila, read when staff open their profile. Read only, and nothing is kept here.
// Which EFC member to ask about comes from the hub's own student record, never from the browser.
// Needs the EFC role observationsRead on the key (EFC_KEY). Kept apart from the efc function, which syncs attendance.
import { createClient } from "jsr:@supabase/supabase-js@2";
const BASE = "https://api.efcaquila.com/version/1";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const link = (v: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(String(v ?? "")) ? String(v) : null);
let loc = "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  if (!(await user.rpc("can_do", { p_do: "families.observations", p_level: "read" })).data) return json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Permissions." }, 403);
  const key = Deno.env.get("EFC_KEY");
  if (!key) return json({ ok: false, error: "EFC isn't connected. See Settings, EFC." });
  const get = async (path: string) => {
    const r = await fetch(BASE + path, { headers: { "X-API-KEY": key, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    return { code: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const { data: s } = await createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).from("students").select("efc_id").eq("id", String((await req.json().catch(() => ({}))).id ?? "")).maybeSingle();
    if (!s) return json({ ok: false, error: "Student not found." }, 404);
    if (!s.efc_id) return json({ ok: true, linked: false, list: [] });
    if (!loc) {
      const r = await get("/identity"), l = ((r.body as { locations?: Row[] } | null)?.locations ?? [])[0];
      if (r.code !== 200 || !l) return json({ ok: false, error: `EFC did not accept the key (answer ${r.code}).` });
      loc = String(l.id ?? l.locationId ?? "");
    }
    const r = await get(`/locations/${encodeURIComponent(loc)}/members/${encodeURIComponent(s.efc_id)}/observations?limit=200`);
    if (r.code === 403) return json({ ok: false, needs_role: true, error: "The EFC key isn't allowed to read observations yet. It needs the observationsRead role in EFC." });
    if (r.code !== 200 || !Array.isArray(r.body)) return json({ ok: false, error: `EFC couldn't give the observations just now (answer ${r.code}).` });
    // only what the profile shows: a class observation names other children by id, and those stay here
    const list = (r.body as Row[]).map((o) => ({
      id: String(o.id), text: o.content ? String(o.content) : "", at: o.createdOn ?? null, shared: !!o.published, group: ((o.memberIds as unknown[] | null) ?? []).length > 1,
      by: (o.author as Row | null)?.name ?? null, family: (o.author as Row | null)?.kind === "member",
      media: ((o.media as Row[] | null) ?? []).filter((m) => m.state === "ready" && link(m.url)).map((m) => ({ kind: m.kind, url: link(m.url), thumb: link(m.thumbnailUrl) })),
    }));
    return json({ ok: true, linked: true, list, capped: list.length === 200 });
  } catch (e) { return json({ ok: false, error: (e as Error)?.name === "TimeoutError" ? "EFC took too long to answer." : "Couldn't reach EFC just now." }); }
});
