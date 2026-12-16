// Ascendance Hub: read-only bridge to GoHighLevel (LeadConnector).
// The token lives only in the Supabase secret GHL_TOKEN. Callers must be signed-in staff; pulling contacts needs owner/admin.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = "https://services.leadconnectorhq.com", VERSION = "2021-07-28";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9) || null;

async function search(token: string, location: string, page: number, pageLimit: number): Promise<{ code: number; body: Row | null; text: string }> {
  const r = await fetch(BASE + "/contacts/search", {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, Version: VERSION, Accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ locationId: location, page, pageLimit, sort: [{ field: "dateAdded", direction: "desc" }] }),
  });
  const text = await r.text();
  let body: Row | null = null; try { body = JSON.parse(text); } catch { /* not json */ }
  return { code: r.status, body, text: text.slice(0, 200) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: staff } = await user.rpc("is_staff");
  if (!staff) return json({ ok: false, error: "Staff only." }, 403);
  const { data: admin } = await user.rpc("is_admin");
  const body = (await req.json().catch(() => ({}))) as { act?: string; page?: number; started?: string };
  const token = Deno.env.get("GHL_TOKEN") ?? "";
  if (!token) return json({ ok: false, connected: false, error: "No GHL token yet. Add GHL_TOKEN in Supabase: Edge Functions, Secrets." });
  const db = createClient(url, svc);
  const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
  const location = String(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | null)?.location_id || "");
  if (!location) return json({ ok: false, connected: false, error: "No GHL location ID yet. Add it in Settings, GHL." });

  if (body.act === "check" || !body.act) {
    const r = await search(token, location, 1, 1);
    if (r.code !== 200) return json({ ok: false, connected: false, error: `GHL did not accept the token for this location (answer ${r.code}: ${r.text}).` });
    return json({ ok: true, connected: true, contacts: Number(r.body?.total ?? 0) });
  }

  if (body.act === "pull") {
    if (!admin) return json({ ok: false, error: "Owner or admin only." }, 403);
    const started = body.started || new Date().toISOString(), t0 = Date.now();
    let page = Math.max(1, Number(body.page) || 1), got = 0, more = true;
    while (more && Date.now() - t0 < 45000) {
      const r = await search(token, location, page, 100);
      if (r.code !== 200 || !r.body) return json({ ok: false, error: `GHL answered ${r.code} while listing contacts: ${r.text}` });
      const list = (r.body.contacts as Row[] | undefined) ?? [];
      const rows = list.map((c) => ({
        id: String(c.id),
        name: String(c.contactName ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).trim() || null,
        phone: c.phone ? String(c.phone) : null, mobile9: last9(c.phone), email: c.email ? String(c.email) : null,
        tags: Array.isArray(c.tags) ? (c.tags as unknown[]).map(String) : [],
        source: c.source ? String(c.source) : null, added_at: c.dateAdded ? String(c.dateAdded) : null, pulled_at: started,
      }));
      if (rows.length) { const { error } = await db.from("ghl_contacts").upsert(rows); if (error) return json({ ok: false, error: error.message }); }
      got += rows.length; page++;
      more = list.length === 100 && page <= 100; // GHL search stops at 10,000 results
    }
    if (more) return json({ ok: true, more: true, page, started, got });
    await db.from("ghl_contacts").delete().lt("pulled_at", started);
    const { count } = await db.from("ghl_contacts").select("id", { count: "exact", head: true });
    await db.from("settings").upsert({ key: "ghl", value: { ...((set?.value as Row) ?? {}), location_id: location, last_pull: new Date().toISOString(), contacts: count ?? 0 } });
    return json({ ok: true, more: false, got, contacts: count ?? 0 });
  }

  return json({ ok: false, error: "Unknown request." }, 400);
});
