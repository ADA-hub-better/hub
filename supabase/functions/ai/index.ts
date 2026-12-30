// Ascendance Hub: Claude suggestions for Texts & emails and Workflows (22 Dec 2026, Mark).
//  - act "wording": three better versions of one message, keeping its fill-ins.
//  - act "event_pack": every word for one event from the event builder's answers (no family details).
//  - act "report": a report card after a grading (level, result and stars only; the child's name is taken out first and put back after).
//  - act "grading": a suggested mark for a grading video, from still pictures of it. Off until an owner switches it on (settings "grading").
//    Claude sees the pictures, the level and its skills: never the child's name. A person still gives the mark.
//  - act "workflows": new workflows worth adding, from the studio's own numbers (counts only) and the messages already set up.
// Nothing here sends or saves anything: staff pick a suggestion, it's saved switched off, and an owner approves it.
// Apart from those pictures, Claude only ever sees counts and wording: no family names, mobiles or emails. The key lives in the secret ANTHROPIC_API_KEY.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const MODEL = "claude-sonnet-5-5";
const FILLS = ["parent", "students", "studio", "phone", "ref", "link", "start", "end", "back", "notice_start", "last_payment", "last_class", "plan", "effective", "pass_start", "pass_end", "first_class", "pass_link", "reason", "staff", "class", "round", "app", "level", "discipline", "event", "event_date"];
const TRIGGERS: Record<string, string[]> = {
  pass: ["pass_start", "pass_end_nojoin"], hold: ["hold_start", "hold_end"], cancel: ["cancel_last_before", "cancel_last_after"],
  makeup: ["makeup_expiry"], care: ["joined", "away", "birthday"], events: ["event_before", "event_after"]
};
const VOICE = `You write texts and emails for Ascendance Academy, a small community dance, circus and acro school at Caringbah in Sydney, run by its owner Natasha.
Its values: Confidence, Respect, Inclusivity, Enjoyment, Friendship. Families join any time (rolling memberships, no terms: never say "term" or "new term").
New families start with a 7-day Unlimited Class Pass. Missed classes earn free make-ups. Notice to cancel is 1 month.
Write warm, plain Australian English, like a friendly front desk: short sentences, the child's name, one clear next step. Sign off as the Ascendance team.
Rules: texts have no emoji and stay under 300 characters (one or two SMS). Never invent prices, discounts, offers, dates or policies.
Don't use "you don't have an X problem, you have a Y problem" style contrasts. Only use these fill-ins, in curly brackets: ${FILLS.map((f) => "{" + f + "}").join(" ")}.`;

// Claude's daily limits (0042_limits.sql): each use is claimed first at the most it could cost, then set to what it did cost.
const USD_IN = 2 / 1e6, USD_OUT = 10 / 1e6; // Claude Sonnet 5.5's price per token. Change these with the model.
async function askClaude(db: SupabaseClient, me: string, body: { model: string; max_tokens: number; system: string; messages: { role: string; content: string | Record<string, unknown>[] }[] }, cost?: { chars: number; pics: number }): Promise<string> {
  const key = Deno.env.get("ANTHROPIC_API_KEY"); if (!key) throw new Error("No Claude key yet. Add ANTHROPIC_API_KEY in Supabase: Edge Functions, Secrets.");
  const send = JSON.stringify(body), most = (cost ? cost.chars + cost.pics * 1600 : send.length) * USD_IN + body.max_tokens * USD_OUT;
  const { data: c, error } = await db.rpc("usage_claim", { p_kind: "claude", p_staff: me || null, p_usd: most });
  if (error || !c) throw new Error("Couldn't check today's Claude limit. Try again.");
  if (!c.ok) throw new Error(c.error);
  const done = (ok: boolean, usd: number | null = null) => db.rpc("usage_done", { p_id: c.id, p_ok: ok, p_usd: usd });
  let r: Response, b;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(90000), headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: send });
    b = await r.json();
  } catch { await done(true); throw new Error("Claude took too long to answer. Try again in a minute."); } // it may still be charged, so it counts at the full amount
  if (!r.ok) { await done(false); throw new Error("Claude answered " + r.status + ": " + String(b?.error?.message ?? "").slice(0, 160)); }
  const u = b.usage; await done(true, u ? ((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0)) * USD_IN + (u.output_tokens ?? 0) * USD_OUT : null);
  return (b.content ?? []).filter((x: { type: string }) => x.type === "text").map((x: { text: string }) => x.text).join("");
}
async function claudeJson(db: SupabaseClient, me: string, system: string, user: string, max = 2500) {
  const text = await askClaude(db, me, { model: MODEL, max_tokens: max, system, messages: [{ role: "user", content: user }] });
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error("Claude didn't return suggestions. Try again.");
  return JSON.parse(m[0]);
}
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
const okFills = (t: string) => (t.match(/\{(\w+)\}/g) ?? []).every((x) => FILLS.includes(x.slice(1, -1)));
const days = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const [use, mark] = (await Promise.all(["claude.use", "grading.mark"].map((k) => user.rpc("can_do", { p_do: k, p_level: "write" })))).map((x) => x.data === true);
  const no = () => json({ ok: false, error: "Your permissions don't include asking Claude. An owner can change them in Settings, Permissions." }, 403);
  if (!use && !mark) return no();
  const raw = await req.text(), pics = raw.startsWith('{"act":"grading"'); if (raw.length > (pics ? 2500000 : 20000)) return json({ ok: false, error: "That's too long for Claude. Shorten it and try again." }, 400);
  let body: Record<string, unknown> = {}; try { body = JSON.parse(raw) ?? {}; } catch { /* unknown request below */ }
  if (body.act === "grading" ? !mark : !use) return no();
  const db = createClient(url, svc);
  const me = String((await user.rpc("my_staff_id")).data ?? "");
  const claude = (system: string, ask: string, max?: number) => claudeJson(db, me, system, ask, max);
  try {
    if (body.act === "wording") {
      const ch = body.channel === "email" ? "email" : "sms";
      const out = await claude(VOICE, `Improve this ${ch === "sms" ? "text message" : "email"}. When it sends: ${String(body.when ?? "")}. Section: ${String(body.flow ?? "")}.
${body.subject ? "Subject: " + String(body.subject) + "\n" : ""}Current wording:
${String(body.body ?? "")}

Keep every fill-in that matters (especially {link} and {app} if present). Give three different versions: one close to the original but better, one shorter, one warmer.
Answer with JSON only: {"options":[{"label":"...","subject":${ch === "email" ? '"..."' : "null"},"body":"...","why":"one short sentence"}],"notes":"anything the owner should check, or empty"}`);
      const options = (out.options ?? []).filter((o: { body?: string }) => o.body && okFills(o.body) && !(ch === "sms" && emoji.test(o.body))).slice(0, 3);
      return json({ ok: true, options, notes: String(out.notes ?? "") });
    }
    if (body.act === "workflows") {
      const c = async (t: string, f: (q: any) => any) => (await f(db.from(t).select("id", { count: "exact", head: true }))).count ?? 0;
      const [students, passes90, joined90, notJoining90, noShow90, holds180, cx180, events] = await Promise.all([
        c("students", (q) => q.eq("status", "active")), c("trials", (q) => q.gte("pass_start", days(90))), c("trials", (q) => q.gte("pass_start", days(90)).eq("status", "joined")),
        c("trials", (q) => q.gte("pass_start", days(90)).eq("status", "not_joining")), c("trials", (q) => q.gte("pass_start", days(90)).eq("status", "no_show")),
        c("holds", (q) => q.gte("created_at", days(180))), c("cancellations", (q) => q.gte("created_at", days(180))), c("events", (q) => q.eq("status", "upcoming"))]);
      const { data: why } = await db.from("cancellations").select("reason").gte("created_at", days(180));
      const reasons: Record<string, number> = {}; (why ?? []).forEach((r: { reason: string }) => { reasons[r.reason] = (reasons[r.reason] ?? 0) + 1; });
      const { data: autos } = await db.from("automations").select("flow, name, description, channel, trigger, trigger_days, custom").neq("flow", "archived");
      const { data: wfs } = await db.from("workflows").select("name, flow, trigger");
      const facts = { active_students: students, class_passes_last_90_days: passes90, joined_from_pass: joined90, not_joining: notJoining90, no_shows: noShow90,
        holds_last_180_days: holds180, cancellations_last_180_days: cx180, cancellation_reasons: reasons, upcoming_shows_or_exams: events };
      const out = await claude(VOICE + `\nYou also advise the owner on which automatic family messages are worth adding.`,
        `The studio's numbers (counts only): ${JSON.stringify(facts)}
Messages already set up: ${JSON.stringify((autos ?? []).map((a: Record<string, unknown>) => [a.flow, a.channel, a.name, a.custom ? a.trigger + " " + a.trigger_days + " days" : a.description]))}
Workflows already built: ${JSON.stringify(wfs ?? [])}
${body.focus ? "The owner wants ideas for: " + String(body.focus) + "\n" : ""}
Suggest up to 4 new workflows that would most help: more class passes turning into members, keeping families, fewer cancellations, and families feeling looked after. Don't repeat what's already set up. Keep it light: families mustn't get too many messages.
Each workflow uses one section and one trigger from this list: ${JSON.stringify(TRIGGERS)} (pass_start: days after a class pass starts; pass_end_nojoin: days after a pass ends without joining; hold_start: days after a hold starts; hold_end: days before a hold ends; cancel_last_before / cancel_last_after: days before / after their last class; makeup_expiry: days before a make-up credit runs out; joined: days after a family joins; away: days since a child last came; birthday: days before a birthday; event_before / event_after: days before / after a show or exam they're in).
Answer with JSON only: {"suggestions":[{"name":"...","flow":"pass","trigger":"pass_start","why":"one or two sentences, tied to the numbers","steps":[{"days":3,"channel":"sms","name":"...","subject":null,"body":"..."}]}]}`, 4000);
      const sugg = (out.suggestions ?? []).filter((s: { flow: string; trigger: string; steps?: unknown[] }) => TRIGGERS[s.flow]?.includes(s.trigger) && Array.isArray(s.steps) && s.steps.length)
        .map((s: { steps: { channel: string; body: string; days: number }[] }) => ({ ...s, steps: s.steps.filter((x) => x.body && okFills(x.body) && !(x.channel === "sms" && emoji.test(x.body))).map((x) => ({ ...x, channel: x.channel === "email" ? "email" : "sms", days: Math.max(0, Math.min(400, Math.round(+x.days || 0))) })) }))
        .filter((s: { steps: unknown[] }) => s.steps.length).slice(0, 4);
      return json({ ok: true, suggestions: sugg, facts });
    }
    if (body.act === "grading") { // pictures of a child leave the hub here, so everything is checked again: the switch, the video, the parent's no
      const { data: sw } = await db.from("settings").select("value").eq("key", "grading").maybeSingle();
      if (sw?.value?.ai !== true) return json({ ok: false, error: "Marking with Claude is switched off. An owner can switch it on in Videos to mark." });
      const { data: v } = await db.from("grading_videos").select("id, discipline, level, skill_id, uploaded, students(media_ok)").eq("id", String(body.id ?? "")).maybeSingle();
      if (!v || !v.uploaded) return json({ ok: false, error: "That video isn't here any more." });
      if ((v.students as unknown as { media_ok: boolean | null })?.media_ok === false) return json({ ok: false, error: "The parent said no to photos, so Claude can't look at this one." });
      const shots = Array.isArray(body.shots) ? body.shots : [];
      if (!shots.length || shots.length > 12 || !shots.every((x) => typeof x === "string" && x.length < 200000 && /^\/9j\/[A-Za-z0-9+/=]+$/.test(x))) return json({ ok: false, error: "Couldn't take pictures from this video. Mark it yourself." });
      let q = db.from("skills").select("id, name").eq("discipline", v.discipline).eq("level", v.level).order("sort").limit(60); if (v.skill_id) q = db.from("skills").select("id, name").eq("id", v.skill_id);
      const names = ((await q).data ?? []).map((k: { name: string }) => k.name);
      const ask = `Style: ${v.discipline}\nLevel: ${v.level}\n${v.skill_id ? "The video is of this one skill" : "Skills in this level"}: ${JSON.stringify(names)}
The ${shots.length} pictures are stills from one video of a student, evenly spaced and in order. You can't see the movement between them or hear the music, so say "cant_tell" for anything the pictures don't clearly show. Look only at technique. Never describe the student's body, looks, clothes or anyone else in the picture.
Answer with JSON only: {"looks":"ready" or "not_yet" or "unsure","feedback":"2 to 4 short sentences to the student: what went well, then what to work on next","skills":[{"name":"copied exactly from the list","seen":"yes" or "partly" or "no" or "cant_tell","note":"a few words"}]}. Only list skills the video is trying to show.`;
      const system = "You help the teachers at Ascendance Academy, a children's dance, circus and acro school in Sydney, check whether a student is ready for a grading. A teacher watches the whole video and decides; you only suggest. Be kind, specific and honest, in plain Australian English. Use only what you can see.";
      const text = await askClaude(db, me, { model: MODEL, max_tokens: 1500, system, messages: [{ role: "user", content: [...shots.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })), { type: "text", text: ask }] }] }, { chars: ask.length + system.length, pics: shots.length });
      const m = text.match(/\{[\s\S]*\}/); if (!m) return json({ ok: false, error: "Claude didn't return a suggestion. Mark it yourself, or try again." });
      const out = JSON.parse(m[0]), ai = { looks: ["ready", "not_yet"].includes(out.looks) ? out.looks : "unsure", feedback: String(out.feedback ?? "").slice(0, 1500), shots: shots.length,
        skills: (Array.isArray(out.skills) ? out.skills : []).filter((x: { name: string; seen: string }) => names.includes(x?.name) && ["yes", "partly", "no", "cant_tell"].includes(x.seen)).slice(0, 40).map((x: { name: string; seen: string; note: string }) => ({ name: x.name, seen: x.seen, note: String(x.note ?? "").slice(0, 160) })) };
      const { error } = await db.from("grading_videos").update({ ai, ai_at: new Date().toISOString() }).eq("id", v.id); if (error) throw new Error("Couldn't save Claude's suggestion. Try again.");
      return json({ ok: true, ai });
    }
    if (body.act === "report") { // a report card after a grading: only level, result and the stars ticked are sent, never the child's name
      const first = String(body.first ?? "").trim().slice(0, 40), last = String(body.last ?? "").trim().slice(0, 40);
      const hide = (t: string) => [first + " " + last, first, last].map((n) => n.trim()).filter((n) => n.length > 1).reduce((a, n) => a.replace(new RegExp("(?<![\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])", "gu"), "{child}"), t);
      const show = (t: unknown) => String(t ?? "").replace(/\{child\}/g, first || "your child");
      const out = await claude(VOICE.replace(/Rules: texts[^\n]*\n/, "") + `\nYou now write a child's report card after a grading at Ascendance. Talk to the family about their child, warmly and specifically, using only what you are given. Never invent results, skills or events.`,
        `Write {child} wherever the child's name goes; you aren't told it.\nStyle: ${String(body.discipline ?? "")}\nLevel: ${String(body.level ?? "")}\nResult: ${String(body.result ?? "")}\nStars (skills) ticked by their teacher: ${JSON.stringify(((body.stars ?? []) as unknown[]).slice(0, 40))}\nTeacher's own notes so far: ${hide(String(body.notes ?? "")).slice(0, 800)}
Write three short parts: what went really well (2 to 3 sentences), what to work on next (1 to 2 concrete sentences), and a warm teacher's comment to the family (2 to 3 sentences). Keep the teacher's own notes if there are any.
Answer with JSON only: {"strengths":"...","working_on":"...","comment":"..."}`, 1200);
      return json({ ok: true, strengths: show(out.strengths), working_on: show(out.working_on), comment: show(out.comment) });
    }
    if (body.act === "event_pack") { // the event builder: every word for one event, from the owner's answers (no family details)
      const a = (body.a ?? {}) as Record<string, unknown>;
      const out = await claude(VOICE + `\nYou now write everything for one Ascendance event: its landing page, its texts to families, a family email, social posts and a flyer. Use only the facts given. Never invent prices, discounts, offers or activities.`,
        `The event: ${JSON.stringify({ kind: a.kind_label, name: a.name, notes: a.notes, days: a.days, start: a.start, end: a.end, ages: a.ages, price_per_day_or_ticket: a.fee, places: a.cap, includes: a.includes, bring: a.bring, members_note: a.members, bring_a_friend: a.friend, link: a.link })}
Texts must be under 300 characters, no emoji, and may use {parent}, {students}, {event}, {event_date} and {link}. Sign texts "Ascendance".
Answer with JSON only: {"tagline":"one line for under the heading","about":"2 short paragraphs for the page","sms_confirm":"after they book","sms_friend":"2 days after booking, the bring-a-friend invite with {link}","sms_week":"a week before, with what to bring","sms_day":"the day before, with the time","sms_after":"thank you the day after",
"email":{"subject":"...","kicker":"2 to 3 words","heading":"...","subheading":"dates, times, ages","preheader":"...","body":"2 short paragraphs","highlights":"up to 4 lines, each 'Title | one line'","btn_label":"Book now"},"social":["post 1 with the link","post 2 with the link","a short story caption"],"flyer":{"headline":"max 5 words","sub":"2 to 4 words","line":"what's included in one short line"}}`, 3500);
      return json({ ok: true, pack: out });
    }
    return json({ ok: false, error: "Unknown request." }, 400);
  } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : String(e) }); }
});
