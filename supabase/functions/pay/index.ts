// Ascendance Hub: Stripe card payments for event bookings (22 Dec 2026, Mark).
//  - POST {act:"checkout", ref}: the public event page asks for a Stripe Checkout page for its booking (amounts come from the database,
//    never from the page). Families pay on Stripe's own page.
//  - POST from Stripe (the webhook, signed): checkout.session.completed marks the booking paid and puts the children on the event.
//  - POST {act:"status"} (owners): whether the Stripe keys are saved.
// Keys live only in Supabase secrets: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const SK = () => Deno.env.get("STRIPE_SECRET_KEY") ?? "", WH = () => Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

async function stripe(path: string, form: Record<string, string>) {
  const r = await fetch("https://api.stripe.com/v1/" + path, { method: "POST", headers: { Authorization: "Bearer " + SK(), "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  const j = await r.json() as Row; if (!r.ok) throw new Error(s((j.error as Row)?.message) || "Stripe said no (" + r.status + ")."); return j;
}
async function verify(payload: string, header: string) { // Stripe's signature: HMAC-SHA256 of "t.payload" with the webhook secret
  const parts = Object.fromEntries(header.split(",").map((x) => x.split("=") as [string, string]));
  const t = parts.t, v1 = header.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
  if (!t || !v1.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(WH()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(t + "." + payload)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return v1.includes(sig);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const raw = await req.text(), sigH = req.headers.get("stripe-signature");
  if (sigH) { // Stripe telling us about a payment
    if (!WH() || !(await verify(raw, sigH))) return json({ ok: false }, 400);
    const ev = JSON.parse(raw) as Row, obj = ((ev.data as Row)?.object ?? {}) as Row;
    if (ev.type === "checkout.session.completed" && obj.payment_status === "paid") {
      const ref = s((obj.metadata as Row)?.ref); if (ref) { const { data } = await db.rpc("event_paid", { p_ref: ref, p_session: s(obj.id) }); await db.from("audit").insert({ action: "event_paid", detail: { ref, rows: data, amount: Number(obj.amount_total) / 100 } }); }
    }
    return json({ ok: true });
  }
  const b = (JSON.parse(raw || "{}") ?? {}) as Row;
  try {
    if (b.act === "status") {
      const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      if (!(await user.rpc("is_owner")).data) return json({ ok: false, error: "Owners only." }, 403);
      return json({ ok: true, key: !!SK(), live: SK().startsWith("sk_live"), webhook: !!WH(), hook_url: url + "/functions/v1/pay" });
    }
    if (b.act === "checkout") {
      if (!SK()) return json({ ok: false, error: "Card payment isn't set up yet. Your booking is saved: please pay at the studio." });
      const ref = s(b.ref).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
      const { data: rows } = await db.from("event_bookings").select("id, amount, child_first, email, event_id, group_id, status, created_at").eq("ref", ref).eq("status", "pending");
      if (!rows?.length) return json({ ok: false, error: "That booking has already been paid, or has expired. Please book again." });
      const { data: ev } = await db.from("events").select("name, slug").eq("id", rows[0].event_id).single();
      const { data: gs } = await db.from("event_groups").select("id, name").in("id", rows.map((r) => r.group_id));
      const gName = (id: unknown) => s((gs ?? []).find((g) => g.id === id)?.name);
      const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
      const hub = s((set?.value as Row)?.hub_url) || "https://hub.ascendance-online.com";
      const form: Record<string, string> = { mode: "payment", customer_email: s(rows[0].email), "metadata[ref]": ref, "payment_intent_data[metadata][ref]": ref,
        success_url: `${hub}/e/?s=${encodeURIComponent(s(ev?.slug))}&paid=${ref}`, cancel_url: `${hub}/e/?s=${encodeURIComponent(s(ev?.slug))}&cancelled=${ref}`,
        expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60) };
      rows.forEach((r, i) => {
        form[`line_items[${i}][quantity]`] = "1"; form[`line_items[${i}][price_data][currency]`] = "aud";
        form[`line_items[${i}][price_data][unit_amount]`] = String(Math.round(Number(r.amount) * 100));
        form[`line_items[${i}][price_data][product_data][name]`] = `${s(ev?.name)}: ${gName(r.group_id)} (${s(r.child_first)})`.slice(0, 250);
      });
      const cs = await stripe("checkout/sessions", form);
      await db.from("event_bookings").update({ stripe_session: s(cs.id) }).eq("ref", ref).eq("status", "pending");
      return json({ ok: true, url: s(cs.url) });
    }
    return json({ ok: false, error: "Unknown request." }, 400);
  } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : String(e) }); }
});
