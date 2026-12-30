// Puts one child right in EFC once their family has paid (31 Dec 2026, Tate), the way AMA OS does it (its _shared/efcenrol.ts):
// a brother or sister is added under the first child, each goes in their age group and on the programs of their classes, and the first class is booked.
type Row = Record<string, unknown>;
type Efc = (method: string, path: string, body?: Row) => Promise<{ code: number; body: unknown; text: string }>;
const s = (v: unknown) => String(v ?? "").trim(), low = (v: unknown) => s(v).toLowerCase().replace(/\s+/g, " ");
const list = (b: unknown): Row[] => Array.isArray(b) ? b : (["records", "items", "data", "members", "programmes", "groups"].map((k) => (b as Row | null)?.[k]).find(Array.isArray) as Row[] | undefined) ?? [];
const good = (r: { code: number }) => r.code >= 200 && r.code < 300;
/** The hub's style for an EFC program or class name, the same as efc_style() in the database, with EFC's "Dance Program" too. */
export function styleOf(name: unknown) {
  const p = low(name); if (/grading|training|private|lunch|wonderland|ds$/.test(p)) return "";
  if (/tiny stars/.test(p)) return "tiny stars"; for (const k of ["acro", "contemporary", "circus"]) if (p.startsWith(k)) return k;
  if (/^dance( program(me)?)?$/.test(p)) return "dance"; return /^(ballet|jazz|tap|hip hop)$/.test(p) ? p : "";
}
const AGES = ["tiny stars", "shooting stars", "shining stars", "future stars", "all stars"];
// EFC's update replaces the whole member, so it is read first and sent back as it was, with only the group and a missing date of birth added
const KEEP = ["title", "firstName", "middleName", "lastName", "gender", "dob", "contactTitle", "contactFirstName", "contactLastName", "contactDob", "contactInformation", "address1", "address2", "town", "county", "postCode", "email", "telephoneHome", "telephoneMobile", "telephoneWork", "mediaConsent", "alerts", "customProperty1", "customProperty2", "customProperty3", "customProperty4", "customProperty5", "customProperty6", "customProperty7", "customProperty8", "customProperty9", "customProperty10", "referrerId", "enrolmentReference", "enrolmentRank", "enrolmentReason", "licenceNumber", "licenceExpiryDate", "uniformSize", "beltSize"];

export async function catalog(efc: Efc, at: string) {
  const [p, g] = await Promise.all([efc("GET", at + "/programmes"), efc("GET", at + "/groups")]); if (p.code !== 200) throw new Error(`EFC programs ${p.code}`);
  const programs: Record<string, string[]> = {}; for (const x of list(p.body)) { const k = styleOf(x.name); if (k) (programs[k] ??= []).push(s(x.id)); }
  return { programs, groups: Object.fromEntries(list(g.body).map((x) => [low(x.name), s(x.id)])) as Record<string, string> };
}
export type Cat = Awaited<ReturnType<typeof catalog>>;

export async function enrolChild(efc: Efc, at: string, cat: Cat, job: Row, k: Row): Promise<Row> {
  const p = job.parent as Row, warn: string[] = [], out: Row = { hash: k.hash, warn }, name = `${s(k.first)} ${s(k.last)}`, gid = k.grp ? cat.groups[low(k.grp)] ?? "" : "";
  try {
    const want = Object.entries(k.programs as Record<string, number | null>), missing = want.filter(([st]) => (cat.programs[st] ?? []).length !== 1).map(([st]) => st);
    if (missing.length) { out.final = true; throw new Error(`EFC has no one program for ${missing.join(", ")}`); }
    let id = s(k.member);
    if (!id) { // a brother or sister: the one EFC has under this mobile and name, else added under the first child
      const q = await efc("GET", `${at}/members/query?telephone=${encodeURIComponent(s(p.mobile))}&pageSize=50`); if (q.code !== 200) throw new Error(`EFC member search ${q.code}`);
      const hit = list(q.body).find((m) => low(m.firstName) === low(k.first) && low(m.lastName) === low(k.last)); id = s(hit?.id ?? hit?.memberId);
      if (!id) {
        const r = await efc("POST", at + "/members", { firstName: k.first, lastName: k.last, gender: "unspecified", ...(k.dob ? { dob: k.dob } : {}), familyHeadId: job.member, contactFirstName: p.first, contactLastName: p.last, email: p.email, telephoneMobile: p.mobile, pipeline: false });
        id = s((r.body as Row | null)?.id ?? (r.body as Row | null)?.memberId); if (!good(r) || !id) throw new Error(`EFC add member ${r.code} ${r.text}`);
      }
    }
    out.member = id; const M = `${at}/members/${encodeURIComponent(id)}`;
    const e = await efc("GET", M + "/enrolment"), b = (e.body ?? {}) as Row; if (e.code !== 200 && e.code !== 404) throw new Error(`EFC enrolment ${e.code}`);
    // enrolled by this sign-up: the package may have put them on every program, so they get exactly theirs. A member from before keeps what they had.
    const on = low(b.status) === "enrolled", old = on && !(k.new === true && s(b.enrolledOn).slice(0, 10) >= s(job.signed)), mine = new Map(want.map(([st, n]) => [cat.programs[st][0], n]));
    const keep = old ? list(b.programmes ?? []).filter((x) => !mine.has(s(x.programmeId))).map((x) => ({ programmeId: s(x.programmeId), sessionsPerWeek: x.sessionsPerWeek == null ? null : Number(x.sessionsPerWeek) })) : [];
    const programmes = [...keep, ...[...mine].map(([programmeId, sessionsPerWeek]) => ({ programmeId, sessionsPerWeek }))];
    const w = await efc("PUT", M + "/enrolment/enrol", on ? { enrolledOn: null, expiredOn: b.expiredOn ?? null, programmes } : { enrolledOn: job.start, programmes }); if (!good(w)) throw new Error(`EFC enrol ${w.code} ${w.text}`);
    out.ok = true; out.programs = k.programs;
    // the rest never undoes the enrolment: the office is told instead
    if (k.new === true) {
      try {
        const g = await efc("GET", M), m = (g.body ?? {}) as Row; if (g.code !== 200) throw new Error(`read ${g.code}`);
        const have = list(m.groups ?? []), aged = have.some((x) => AGES.includes(low(x.name))), body: Row = {}; for (const f of KEEP) if (f in m) body[f] = m[f];
        if (!s(body.gender)) body.gender = "unspecified"; const dob = !s(body.dob) && !!k.dob; if (dob) body.dob = k.dob;
        body.groupIds = [...have.map((x) => s(x.id)).filter(Boolean), ...(!aged && gid ? [gid] : [])];
        if (dob || (!aged && gid)) { const r = await efc("PUT", M, body); if (!good(r)) throw new Error(`update ${r.code}`); }
        if (!aged && !gid) warn.push(k.grp ? `EFC has no group called ${s(k.grp)}. Please choose their group in EFC.` : "no school year in the hub, so please choose their group in EFC.");
      } catch { warn.push(`please put them in ${k.grp ? s(k.grp) : "their group"} in EFC.`); }
      const text = `Ascendance Hub: enrolled from joining form ${s(job.ref)}. ${s(k.plan)}: ${want.map(([st, n]) => st + (n ? ` ${n} a week` : "")).join(", ")}.`;
      try { const n = await efc("POST", M + "/notes", { content: text }); if (n.code === 400 || n.code === 422) await efc("POST", M + "/notes", { text }); } catch { /* only a note */ }
    }
    const f = k.first_class as Row | null, tag = f ? `${s(f.date)} ${s(f.start)} ${s(f.style)}` : "";
    if (f && s(k.booked) !== tag) {
      const q = await efc("GET", `${at}/calendar/sessions?dateFrom=${s(f.date)}&dateTo=${s(f.date)}`), ses = list(q.body).find((x) => s(x.date ?? f.date).slice(0, 10) === s(f.date) && styleOf(x.name) === s(f.style) && s(x.startTime).slice(0, 5) === s(f.start));
      const r = ses ? await efc("POST", `${at}/calendar/sessions/${encodeURIComponent(s(ses.id))}/${s(f.date)}/bookings`, { memberId: id }) : null;
      if (!r || !good(r)) warn.push(`first class ${s(f.name)} on ${s(f.date)} at ${s(f.start)} is ${ses ? "not booked in EFC (it may be full there)" : "not on EFC's timetable"}. Please book it in EFC.`);
      out.booked = tag;
    }
  } catch (e) { if (!out.ok) out.error = `${(e as Error).message}`.slice(0, 200); else warn.push(`please check ${name}'s first class in EFC.`); }
  return out;
}
