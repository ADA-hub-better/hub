// The email with a family's recommended plan and their joining link. It is built from the saved joining form, never from the page that asks for it,
// and it only uses what the family is meant to see: the fact finding (why, notes, importance) stays with staff.
import { button, esc, F, INK, LINE, PLUM, type Row, s, shell, SOFT } from "./brand.ts";
const money = (n: unknown) => { const v = Math.round((Number(n) || 0) * 100) / 100; return "$" + (v % 1 ? v.toFixed(2) : v.toLocaleString("en-AU")); };
/** "tate" and "TATE" were typed in a hurry; "AJ" and "McKenna" were not. */
export const tidyName = (v: unknown) => { const n = s(v); return n && (n === n.toLowerCase() || (n.length > 3 && n === n.toUpperCase())) ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_a, a, b) => a + b.toUpperCase()) : n; };

export function joinMail(j: Row, parentFirst: string, studio: Row, url: string): string {
  const kids = (Array.isArray(j.kids) ? j.kids : []) as Row[], name = esc(studio.name) || "Ascendance Academy", start = s((j.facts as Row | null)?.start), due = Number(j.due) || 0;
  const when = /^\d{4}-\d\d-\d\d$/.test(start) ? new Date(start + "T12:00:00Z").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "";
  const later = start > new Date(Date.now() + 14 * 864e5).toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" }); // the joining fee is paid at sign-up (0100)
  const some = kids.some((k) => Array.isArray(k.classes) && k.classes.length), tel = s(studio.phone), hello = esc(tidyName(parentFirst)) || "there";
  const card = kids.map((k) => {
    const [plan, ...more] = s(k.plan).split(": "), classes = (Array.isArray(k.classes) ? k.classes : []).map((c) => { const i = s(c).lastIndexOf(", "); return i > 0 ? [s(c).slice(0, i), s(c).slice(i + 2)] : [s(c), ""]; });
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;border:1px solid ${LINE};border-radius:14px;border-collapse:separate"><tr><td style="padding:20px 22px;font:15px/1.5 ${F};color:${INK}">
<div style="color:${SOFT}">For ${esc(tidyName(tidyName(k.name).split(/\s+/)[0]))}</div>
<div style="font:bold 24px/1.25 ${F};color:${PLUM};margin:2px 0 0">${esc(plan)}</div>${more.length ? `<div>${esc(more.join(": "))}</div>` : ""}${classes.length ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0">${classes.map(([c, t]) => `<tr><td valign="top" style="padding:9px 10px 9px 0;border-top:1px solid ${LINE};font:bold 15px/1.45 ${F};color:${INK}">${esc(c)}</td><td valign="top" align="right" style="padding:9px 0;border-top:1px solid ${LINE};font:15px/1.45 ${F};color:${SOFT}">${esc(t)}</td></tr>`).join("")}</table>` : ""}</td></tr></table>`;
  }).join("");
  const cell = (label: string, big: string, note: string) => `<td width="50%" valign="top" style="padding:16px 18px;font:14px/1.45 ${F};color:${SOFT}">${label}<div style="font:bold 26px/1.25 ${F};color:${INK}">${big}</div>${note}</td>`;
  return shell(`<h1 style="margin:0 0 6px;font:bold 26px/1.25 ${F};color:${INK}">Hi ${hello}, here&#39;s your plan</h1>
<p style="margin:0 0 20px">This is the plan we talked about.${when ? ` You&#39;d start on <b>${when}</b>.` : ""}</p>
${card}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f1fc" style="margin:0 0 ${some ? 10 : 24}px;background:#f7f1fc;border-radius:14px"><tr>${cell("Each week", money(j.weekly), "by direct debit")}${due ? cell(later ? "When you sign up" : "When you join", money(due), esc(j.due_note)) : ""}</tr></table>
${some ? `<p style="margin:0 0 24px;font-size:14px;color:${SOFT}">These are the classes we suggest. We&#39;ll confirm the spots with you.</p>` : ""}
${button(url, "Start the joining form")}
<p style="margin:12px 0 26px;text-align:center;font-size:14px;color:${SOFT}">It takes about 5 minutes and saves as you go.</p>
<p style="margin:0">Any questions, just reply${tel ? ` or call <a href="tel:${esc(tel.replace(/[^\d+]/g, ""))}" style="color:${PLUM}">${esc(tel).replace(/ /g, "&nbsp;")}</a>` : ""}.</p>
<p style="margin:16px 0 0">See you in the studio,<br>The ${esc(studio.short) || name} team</p>`, studio, { peek: `${money(j.weekly)} a week. Joining takes about 5 minutes.`, foot: `Button not working? <a href="${esc(url)}" style="color:${PLUM}">${esc(url.replace(/^https?:\/\//, ""))}</a>` });
}
