// The Ascendance look for every email the hub sends: the logo, a white card and the studio's address. Family emails (mail_jobs) are designed in the hub and already have it.
export type Row = Record<string, unknown>;
export const s = (v: unknown) => String(v ?? "").trim();
export const esc = (v: unknown) => s(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const F = "Arial,Helvetica,sans-serif", INK = "#2b2540", SOFT = "#6b6380", PLUM = "#742083", LINE = "#e9dff4";

export const button = (url: string, label: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#d11a68" style="background:#d11a68;border-radius:12px"><a href="${esc(url)}" target="_blank" style="display:block;padding:16px 20px;font:bold 17px ${F};color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;

/** The whole email around what it says. `inner` and `foot` are HTML, `peek` is the line shown in the inbox list. */
export function shell(inner: string, studio: Row, { peek = "", foot = "" } = {}): string {
  const name = esc(studio.name) || "Ascendance Academy";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${name}</title></head>
<body style="margin:0;padding:0;background:#f4f0fa">${peek ? `<div style="display:none;max-height:0;overflow:hidden">${esc(peek)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f0fa"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:18px">
<tr><td align="center" style="padding:28px 24px 6px"><img src="https://hub.ascendance-online.com/img/logo.png" width="170" alt="${name}" style="display:block;width:170px;height:auto;border:0;font:bold 20px ${F};color:${PLUM}"></td></tr>
<tr><td style="padding:18px 26px 28px;font:16px/1.6 ${F};color:${INK}">
${inner}</td></tr></table>
<p style="margin:18px 0 0;font:13px/1.6 ${F};color:${SOFT}">${name}${s(studio.address) ? `<br>${esc(studio.address)}` : ""}${s(studio.phone) ? `<br>${esc(studio.phone)}` : ""}${foot ? `<br>${foot}` : ""}</p>
</td></tr></table></body></html>`;
}

const HUB = /^https:\/\/hub\.ascendance-online\.com\//, link = (t: string) => t.replace(/https?:\/\/[^\s<]+[^\s<.,!?)]/g, (u) => `<a href="${u}" style="color:${PLUM}">${u}</a>`);
const LABEL: [RegExp, string][] = [[/\/(j|join)\//, "Open the joining form"], [/\/sign\//, "Check the details and sign"], [/\/(p|pass)\//, "Open your class pass"], [/\/(trial|f)\//, "Book a free trial"], [/\/book\//, "Book a class pass"], [/\/me\//, "Open the parent app"], [/\/spot\//, "See the spot"], [/\/e\//, "See the event"]];
/** Plain words as the studio typed them. One of our links alone on a line is a button, a line in capitals is a heading, and lines starting with - are a list. */
export function words(text: string): string {
  return s(text).replace(/\r/g, "").split(/\n\s*\n/).map((block) => {
    const out: string[] = []; let run: string[] = [], list: string[] = [];
    const flush = () => { if (run.length) out.push(`<p style="margin:0 0 16px">${run.join("<br>")}</p>`); if (list.length) out.push(`<ul style="margin:0 0 16px;padding:0 0 0 22px">${list.map((x) => `<li style="margin:0 0 6px">${x}</li>`).join("")}</ul>`); run = []; list = []; };
    for (const line of block.split("\n").map((x) => x.trim())) {
      if (HUB.test(line) && !/\s/.test(line)) { flush(); out.push(`<div style="margin:6px 0 22px">${button(line, LABEL.find(([r]) => r.test(line))?.[1] ?? "Open the link")}</div>`); }
      else if (line.length > 4 && line.length < 60 && line === line.toUpperCase() && /[A-Z]{4}/.test(line) && !/\d/.test(line)) { flush(); out.push(`<h2 style="margin:24px 0 8px;font:bold 18px/1.35 ${F};color:${PLUM}">${esc(line[0] + line.slice(1).toLowerCase())}</h2>`); }
      else if (/^[-•]\s+/.test(line)) { if (run.length) flush(); list.push(link(esc(line.replace(/^[-•]\s+/, "")))); }
      else { if (list.length) flush(); run.push(link(esc(line))); }
    }
    flush(); return out.join("");
  }).join("");
}
