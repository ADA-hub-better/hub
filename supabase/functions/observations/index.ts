// Ascendance Hub: one child's observations from EFC Aquila, read when staff open their profile, and new ones added there (act: "add", with up to six photos). Neither the text nor the photos are kept here.
// Which EFC member to ask about comes from the hub's own student record, never from the browser.
// EFC names the hub's key as the author, so each one added here is signed with the staff member's name, and the signature is read back as the author.
// Needs the EFC role observationsRead on the key (EFC_KEY), and observationsWrite to add, photos included. Kept apart from the efc function, which syncs attendance.
// Built to answer quickly from a cold start (30 Dec 2026): no library to load, the hub's own lookups side by side, and one call to EFC.
const BASES = ["https://api.efcaquila.com/version/1", "https://api.efcaquila.net/version/1"]; // a key works on one of them, the same as in the efc function
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "7200" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const link = (v: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(String(v ?? "")) ? String(v) : null);
type Place = { at: number; loc: string }; // which address, and the studio's id there. Only the address's number is saved, so a changed setting can't send the key anywhere else
type Post = { key: string; body: Row | Uint8Array<ArrayBuffer>; type?: string };
let place: Place | null = null;
const good = (p: Row | null | undefined): Place | null => (p && BASES[Number(p.at)] && p.loc ? { at: Number(p.at), loc: String(p.loc) } : null);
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
/** One photo as EFC wants it. The bytes and the key are the same every time the same photo is sent from the same form, so a second Save can't store it twice. */
async function photo(p: Uint8Array, key: string): Promise<Post> {
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", p as Uint8Array<ArrayBuffer>))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join(""), edge = "hub-" + hash, e = new TextEncoder();
  const a = e.encode(`--${edge}\r\nContent-Disposition: form-data; name="file"; filename="observation.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), z = e.encode(`\r\n--${edge}--\r\n`), body = new Uint8Array(a.length + p.length + z.length);
  body.set(a); body.set(p, a.length); body.set(z, a.length + p.length); return { key: `${key}-${hash}`, body, type: `multipart/form-data; boundary=${edge}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = async (path: string, as: "user" | "hub", body?: Row, prefer = "") => {
    const auth = as === "hub" ? `Bearer ${service}` : req.headers.get("Authorization") || `Bearer ${anon}`;
    const r = await fetch(`${url}/rest/v1/${path}`, { method: body ? "POST" : "GET", headers: { apikey: as === "hub" ? service : anon, Authorization: auth, "Content-Type": "application/json", Prefer: prefer }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) });
    const x = await r.json().catch(() => null); return r.ok ? x : null;
  };
  const one = async (path: string) => ((await db(path, "hub")) as Row[] | null)?.[0] ?? null, can = async (ask: Row) => (await db("rpc/can_do", "user", ask)) === true;
  const noAccess = () => json({ ok: false, error: "Your permissions don't include this. An owner can change them in Settings, Staff access." }, 403);
  if (Number(req.headers.get("Content-Length") ?? 0) > 12e6) return json({ ok: false, error: "Those photos are too big to send together. Take one or two out." }, 413);
  const form = (req.headers.get("Content-Type") ?? "").startsWith("multipart/form-data") ? await req.formData().catch(() => null) : null, files = form ? form.getAll("photo") : [];
  const body = (form ? { act: form.get("act"), id: form.get("id"), key: form.get("key"), text: form.get("text"), share: form.get("share") === "true" } : await req.json().catch(() => ({}))) as Row, add = body.act === "add", share = body.share === true, text = String(body.text ?? "").replace(/\r/g, "").trim();
  const id = String(body.id ?? "");
  try {
    const [read, write, sharing, s, saved, who] = await Promise.all([
      can({ p_do: "families.observations", p_level: "read" }), !add || can({ p_do: "families.observations", p_level: "write" }), !(add && share) || can({ p_do: "families.sharing", p_level: "write" }),
      /^[0-9a-f-]{36}$/i.test(id) ? one(`students?select=id,efc_id,media_ok&id=eq.${id}`) : null, place ? null : one("settings?select=value&key=eq.efc_api"),
      add ? db("rpc/my_staff_id", "user", {}).then((me) => (me ? one(`staff?select=id,name&id=eq.${encodeURIComponent(String(me))}`) : null)) : null,
    ]);
    if (!read || !write || !sharing) return noAccess();
    if (add) {
      if (!text) return json({ ok: false, error: "Write the observation first." }, 400);
      if (text.length > 3800) return json({ ok: false, error: "Keep it under 3,800 characters." }, 400);
      if (!/^[0-9a-f-]{36}$/.test(String(body.key))) return json({ ok: false, error: "Close this and try again." }, 400);
      if (files.length > 6) return json({ ok: false, error: "Six photos at most for each observation." }, 400);
    }
    const key = Deno.env.get("EFC_KEY");
    if (!key) return json({ ok: false, error: "EFC isn't connected. See Settings, EFC." });
    const ask = async (at: number, path: string, post?: Post) => {
      const r = await fetch(BASES[at] + path, { method: post ? "POST" : "GET", headers: { "X-API-KEY": key, Accept: "application/json", ...(post ? { "Content-Type": post.type ?? "application/json", "Idempotency-Key": post.key } : {}) }, body: post ? (post.body instanceof Uint8Array ? post.body : JSON.stringify(post.body)) : undefined, signal: AbortSignal.timeout(post?.type ? 45000 : 15000) });
      return { code: r.status, body: await r.json().catch(() => null) };
    };
    let refused = 0;
    const find = async () => { // both addresses at once, then remembered in settings
      const tries = await Promise.all(BASES.map((_, at) => ask(at, "/identity").catch(() => ({ code: 0, body: null })))); place = null;
      for (const [at, r] of tries.entries()) { const l = ((r.body as { locations?: Row[] } | null)?.locations ?? [])[0]; if (r.code === 200 && l && !place) place = good({ at, loc: l.id ?? l.locationId }); }
      if (!place) refused = tries.find((t) => t.code)?.code ?? 0; else await db("settings?on_conflict=key", "hub", { key: "efc_api", value: place }, "resolution=merge-duplicates");
    };
    /** Asks EFC about this studio. If the remembered place no longer works (a new key), it is found again, once. */
    const efc = async (path: string, post?: Post) => {
      const had = place ??= good(saved?.value as Row); if (!had) await find();
      const go = () => ask(place!.at, `/locations/${encodeURIComponent(place!.loc)}/${path}`, post);
      let r = place ? await go() : null;
      if (had && r && (r.code === 401 || r.code === 404)) { await find(); r = place && (place.at !== had.at || place.loc !== had.loc) ? await go() : place ? r : null; }
      return r;
    };
    const unknown = () => json({ ok: false, error: refused ? `EFC did not accept the key (answer ${refused}).` : "Couldn't reach EFC just now." });
    if (!s) return json({ ok: false, error: "Student not found." }, 404);
    if (!s.efc_id) return add ? json({ ok: false, error: "This child isn't linked to EFC yet." }) : json({ ok: true, linked: false, list: [] });
    if (add) {
      const name = String(who?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80); if (!name) return noAccess();
      const mediaIds: string[] = [];
      if (files.length) {
        if (s.media_ok === false) return json({ ok: false, error: "The parent said no to photos of this child, so nothing was saved. Take the photos out to save the words." });
        const pics = await Promise.all(files.map(async (f) => (f instanceof File && f.size <= 3e6 ? new Uint8Array(await f.arrayBuffer()) : null)));
        if (pics.some((p) => !p || p[0] !== 0xff || p[1] !== 0xd8)) return json({ ok: false, error: "One of those isn't a photo we can send. Nothing was saved." }, 400);
        const sent = await Promise.all((pics as Uint8Array[]).map((p) => photo(p, String(body.key)).then((x) => efc("media", x))));
        if (sent.some((r) => !r)) return unknown();
        if (sent.some((r) => r!.code === 403)) return json({ ok: false, error: "The EFC key isn't allowed to add photos yet. It needs the observationsWrite role in EFC. Nothing was saved." });
        for (const r of sent) { const m = (r!.code < 300 && (r!.body as Row | null)?.id) || ""; if (!m) return json({ ok: false, error: r!.code === 400 ? "EFC couldn't read one of the photos. The observation wasn't saved." : "EFC couldn't take the photos just now. Press Save again: nothing will be added twice." }); mediaIds.push(String(m)); }
      }
      // the same key for the same form: pressing Save again after a slow answer can't add it twice
      const r = await efc("observations", { key: String(body.key), body: { memberIds: [s.efc_id], content: `${text}\n\n— ${name}`, published: share, ...(mediaIds.length ? { mediaIds } : {}) } });
      if (!r) return unknown();
      if (r.code === 403) return json({ ok: false, error: "The EFC key isn't allowed to add observations yet. It needs the observationsWrite role in EFC. Nothing was saved." });
      if (r.code === 409) return json({ ok: false, error: "EFC wouldn't add it: this child may be archived there, or it is still saving. Check the list before you try again." });
      if (r.code === 422) return json({ ok: false, error: "An earlier try may have saved. Check the list before you add it again." });
      const o = Array.isArray(r.body) ? (r.body as Row[])[0] : null;
      if (r.code >= 300 || !o) return json({ ok: false, error: r.code >= 500 || r.code < 300 ? "EFC didn't confirm it saved. Press Save again: it won't be added twice." : `EFC wouldn't save it (answer ${r.code}).` });
      await db("audit", "hub", { by: who!.id, action: "observation_added", detail: { student: s.id, observation: String(o.id), shared: !!o.published, ...(mediaIds.length ? { photos: mediaIds.length } : {}) } }, "return=minimal");
      return json({ ok: true, item: show(o), auto: !!o.published && !share });
    }
    const r = await efc(`members/${encodeURIComponent(String(s.efc_id))}/observations?limit=200`);
    if (!r) return unknown();
    if (r.code === 403) return json({ ok: false, needs_role: true, error: "The EFC key isn't allowed to read observations yet. It needs the observationsRead role in EFC." });
    if (r.code !== 200 || !Array.isArray(r.body)) return json({ ok: false, error: `EFC couldn't give the observations just now (answer ${r.code}).` });
    const list = (r.body as Row[]).map(show);
    return json({ ok: true, linked: true, list, capped: list.length === 200 });
  } catch (e) { if (add) return json({ ok: false, error: "EFC didn't confirm it saved. Press Save again: it won't be added twice." }); return json({ ok: false, error: (e as Error)?.name === "TimeoutError" ? "EFC took too long to answer." : "Couldn't reach EFC just now." }); }
});
