// Ascendance Hub: Stripe card payments for event bookings (22 Dec 2026, Mark) and the 7-day class pass (30 Dec 2026; its refs are P and 11 letters or numbers).
//  - POST {act:"checkout", ref}: the public event page asks for a Stripe Checkout page for its booking (amounts come from the database,
//    never from the page). Families pay on Stripe's own page.
//  - POST from Stripe (the webhook, signed): checkout.session.completed marks the booking paid and puts the children on the event.
//  - POST {act:"status"} (owners): whether the Stripe keys are saved.
// Keys live only in Supabase secrets: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.
import { createClient } from "jsr:@supabase/supabase-js@2";

const PASS = /^P[0-9A-F]{11}$/; // a class pass; event bookings have shorter ones
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const SK = () => Deno.env.get("STRIPE_SECRET_KEY") ?? "", WH = () => Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

async function stripe(path: string, form: Record<string, string>, once: string) { // once: the same key never makes a second payment page
  const r = await fetch("https://api.stripe.com/v1/" + path, { method: "POST", headers: { Authorization: "Bearer " + SK(), "Idempotency-Key": once, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  const j = await r.json() as Row; if (!r.ok) throw new Error(s((j.error as Row)?.message) || "Stripe said no (" + r.status + ")."); return j;
}
async function verify(payload: string, header: string) { // Stripe's signature: HMAC-SHA256 of "t.payload" with the webhook secret
  const parts = Object.fromEntries(header.split(",").map((x) => x.split("=") as [string, string]));
  const t = parts.t, v1 = header.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
  if (!t || !v1.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(WH()), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const enc = new TextEncoder().encode(t + "." + payload);
  for (const h of v1) if (/^[0-9a-f]{64}$/.test(h) && await crypto.subtle.verify("HMAC", k, new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16))), enc)) return true; // constant-time
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const raw = await req.text(), sigH = req.headers.get("stripe-signature");
  if (sigH) { // Stripe telling us about a payment
    if (!WH() || !(await verify(raw, sigH))) return json({ ok: false }, 400);
    const ev = JSON.parse(raw) as Row, obj = ((ev.data as Row)?.object ?? {}) as Row;
    if ((ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") && obj.payment_status === "paid") {
      const ref = s((obj.metadata as Row)?.ref); if (ref) {
        // the database checks the amount. If it can't save, say so, and Stripe tries again later
        const paid = PASS.test(ref) ? "pass_paid" : "event_paid", { data, error } = await db.rpc(paid, { p_ref: ref, p_session: s(obj.id), p_cents: s(obj.currency) === "aud" ? Number(obj.amount_total) || 0 : 0 });
        if (error) { console.log(paid + " " + error.message.slice(0, 200)); return json({ ok: false }, 500); }
        await db.from("audit").insert({ action: paid, detail: { ref, rows: data, amount: Number(obj.amount_total) / 100 } }); }
    }
    return json({ ok: true });
  }
  let b: Row; try { b = (JSON.parse(raw || "{}") ?? {}) as Row; } catch { return json({ ok: false, error: "Unknown request." }, 400); }
  try {
    if (b.act === "status") {
      const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      if (!(await user.rpc("is_owner")).data) return json({ ok: false, error: "Owners only." }, 403);
      return json({ ok: true, key: !!SK(), live: SK().startsWith("sk_live"), webhook: !!WH(), hook_url: url + "/functions/v1/pay" });
    }
    if (b.act === "checkout") {
      if (!SK() || !WH()) return json({ ok: false, error: "Card payment isn't set up yet. Your booking is saved: please pay at the studio." });
      const ref = s(b.ref).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
      const pass = PASS.test(ref);
      const { data: rows } = pass ? await db.from("pass_requests").select("id, amount, email").eq("pay_ref", ref).eq("pay_status", "pending").neq("status", "declined").order("id") : await db.from("event_bookings").select("id, amount, email, event_id, group_id").eq("ref", ref).eq("status", "pending").order("id");
      const gone = () => json({ ok: false, error: "That booking has already been paid, or has expired. Please book again." });
      if (!rows?.length) return gone();
      const { data: page, error: pageErr } = await db.rpc("checkout_get", { p_ref: ref });
      if (pageErr || !page) throw new Error("Card payment is busy. Please try again in a minute.");
      if (page.state === "open") return json({ ok: true, url: s(page.url) }); // back, then pay again: the same payment page
      if (page.state !== "new") return gone();
      const { data: ev } = pass ? { data: null } : await db.from("events").select("name, slug").eq("id", (rows[0] as Row).event_id).single();
      const { data: gs } = pass ? { data: null } : await db.from("event_groups").select("id, name").in("id", rows.map((r) => (r as Row).group_id));
      const gName = (id: unknown) => s((gs ?? []).find((g) => g.id === id)?.name);
      const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
      const hub = s((set?.value as Row)?.hub_url) || "https://hub.ascendance-online.com";
      const page_ = pass ? `${hub}/book/?` : `${hub}/e/?s=${encodeURIComponent(s(ev?.slug))}&`;
      const form: Record<string, string> = { mode: "payment", customer_email: s(rows[0].email), "metadata[ref]": ref, "payment_intent_data[metadata][ref]": ref,
        success_url: `${page_}paid=${ref}`, cancel_url: `${page_}cancelled=${ref}`,
        expires_at: s(page.expires) };
      rows.forEach((r, i) => {
        form[`line_items[${i}][quantity]`] = "1"; form[`line_items[${i}][price_data][currency]`] = "aud";
        form[`line_items[${i}][price_data][unit_amount]`] = String(Math.round(Number(r.amount) * 100));
        form[`line_items[${i}][price_data][product_data][name]`] = pass ? "7-day Unlimited Class Pass" : `${s(ev?.name)}: ${gName((r as Row).group_id)}`.slice(0, 250);
      });
      const cs = await stripe("checkout/sessions", form, `hub-${ref}-${s(page.try)}`);
      const { error: putErr } = await db.rpc("checkout_put", { p_ref: ref, p_try: page.try, p_session: s(cs.id), p_url: s(cs.url) });
      if (putErr) throw new Error("Card payment is busy. Please try again in a minute.");
      return json({ ok: true, url: s(cs.url) });
    }
    return json({ ok: false, error: "Unknown request." }, 400);
  } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : String(e) }); }
});
