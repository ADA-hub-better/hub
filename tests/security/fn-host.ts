// Runs one of the hub's real edge functions locally. The database is the test one (through PostgREST) and Stripe, GHL and Claude are pretend.
const name = Deno.args[0], pg = Deno.env.get("PGPORT"), rest = Number(Deno.env.get("PORT")) + 100, secret = "local-test-secret-local-test-secret-1234";
const b64 = (x: string | Uint8Array) => btoa(typeof x === "string" ? x : String.fromCharCode(...x)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
async function jwt(c: Record<string, unknown>) {
  const h = b64('{"alg":"HS256","typ":"JWT"}') + "." + b64(JSON.stringify(c)), k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return h + "." + b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(h))));
}
const pr = new Deno.Command(Deno.env.get("POSTGREST") || "postgrest", { stdout: "null", stderr: "inherit", env: { PGRST_DB_URI: `postgres://postgres@127.0.0.1:${pg}/hub_test`, PGRST_DB_SCHEMAS: "public", PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: secret, PGRST_SERVER_PORT: String(rest), PGRST_SERVER_HOST: "127.0.0.1" } }).spawn();
Deno.addSignalListener("SIGTERM", () => { pr.kill(); Deno.exit(); });
Deno.env.set("SUPABASE_URL", "http://supabase.test"); Deno.env.set("SUPABASE_ANON_KEY", await jwt({ role: "anon" })); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", await jwt({ role: "service_role" }));
const people = new Map<string, { id: string; email: string; phone?: string; firstName?: string; tags: string[] }>([["g-has", { id: "g-has", email: "mia@example.com", tags: ["Ada Staff Full Access", "other"] }], ["g-family", { id: "g-family", email: "family@example.com", phone: "+61411222333", firstName: "Pat", tags: [] }]]);
const NOON = Math.floor(Date.now() / 864e5) * 86400 + 7200 /* early afternoon in Sydney */, rosters = new Map<number, Record<string, unknown>>(), s_ = (v: unknown) => String(v ?? "");
const real = globalThis.fetch, made = new Map<string, Record<string, string>>(), sent: unknown[] = [], codes = new Map<string, string>(), events = new Map<string, Record<string, string>>();
globalThis.fetch = async (i: string | URL | Request, o?: RequestInit) => {
  const r = new Request(i, o), u = new URL(r.url);
  if (u.pathname.startsWith("/storage/v1/object/event-art/")) return r.headers.get("Authorization")?.includes(".") && !u.pathname.includes("gone") ? new Response("photo-bytes") : new Response("no", { status: 404 });
  if (u.pathname.startsWith("/storage/v1/object/") && u.pathname.includes("grading")) { // a pretend folder for grading videos: what a test names "arrived" is there
    const b = r.body ? await r.json().catch(() => ({})) : {}, p = u.pathname.slice(19); sent.push({ store: r.method + " " + p, ...b });
    if (p.startsWith("upload/sign/")) return Response.json({ url: "/object/" + p + "?token=one-off" });
    if (p.startsWith("list/")) return Response.json(sent.some((x) => (x as { arrived?: string }).arrived === b.search) ? [{ name: b.search }] : []);
    return Response.json([]);
  }
  // pretend sign-in service: logins are the test database's auth.users (through test_login in stubs.sql); every call is kept to look at
  if (u.host === "supabase.test" && u.pathname.startsWith("/auth/v1/")) {
    const b = r.method === "GET" ? {} : await r.json(), key = (r.headers.get("Authorization") || "").replace("Bearer ", ""), admin = key === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), p = u.pathname.slice(9); sent.push({ auth: r.method + " " + p, ...b });
    const login = async (a: Record<string, unknown>) => (await real(`http://127.0.0.1:${rest}/rpc/test_login`, { method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") }, body: JSON.stringify(a) })).json();
    if (p.startsWith("admin/") && !admin) return Response.json({ msg: "no" }, { status: 401 });
    if (p === "admin/users") { const x = await login({ p_email: b.email, p_make: true }); return x.had ? Response.json({ msg: "A user with this email address has already been registered" }, { status: 422 }) : Response.json(x.user); }
    if (p.startsWith("admin/users/")) { const x = await login({ p_id: p.split("/")[2] }); if (b.password) codes.clear(); return Response.json(x.user); }
    if (p === "admin/generate_link") { const x = await login({ p_email: b.email }), c = crypto.randomUUID(); codes.set(c, x.user.id); return Response.json({ ...x.user, action_link: "x", email_otp: "1", hashed_token: c, redirect_to: "", verification_type: "magiclink" }); }
    if (p === "verify") { const id = codes.get(b.token_hash); if (!id) return Response.json({ msg: "Token has expired or is invalid" }, { status: 403 }); codes.delete(b.token_hash); return Response.json({ access_token: await jwt({ sub: id, role: "authenticated" }), refresh_token: "r-" + id, token_type: "bearer", expires_in: 3600, user: { id } }); }
    throw new Error("auth: " + p);
  }
  if (u.host === "supabase.test") { const h = new Headers(r.headers); if (!(h.get("Authorization") || "").replace("Bearer", "").trim()) h.set("Authorization", "Bearer " + h.get("apikey")); return real(`http://127.0.0.1:${rest}` + u.pathname.replace("/rest/v1", "") + u.search, { method: r.method, headers: h, body: r.body ? await r.text() : undefined }); }
  if (u.host === "api.stripe.com") { // like Stripe: the same Idempotency-Key gives the same page back
    const key = r.headers.get("Idempotency-Key") || crypto.randomUUID(), form = Object.fromEntries(new URLSearchParams(await r.text())), had = made.get(key);
    if (had && JSON.stringify({ ...had }) !== JSON.stringify(form)) return Response.json({ error: { message: "Keys for idempotent requests can only be used with the same parameters." } }, { status: 400 });
    made.set(key, form); const n = [...made.keys()].indexOf(key) + 1; return Response.json({ id: "cs_" + n, url: "https://checkout.test/" + n });
  }
  if (u.host === "services.leadconnectorhq.com" && (u.pathname.startsWith("/calendars/") || u.pathname.endsWith("/appointments"))) { // a small pretend GHL calendar
    const b = r.method === "GET" || r.method === "DELETE" ? {} : await r.json(), id = u.pathname.split("/").pop()!; if (r.method !== "GET") sent.push({ cal: r.method, id: r.method === "POST" ? undefined : id, ...b });
    if (r.method === "GET" && /^\/calendars\/cal-/.test(u.pathname)) return Response.json({ calendar: { id, teamMembers: id === "cal-c" ? [{ userId: "u-only" }] : [{ userId: "u-other" }, { userId: "u-" + id, isPrimary: true }] } });
    if (b.ignoreFreeSlotValidation && (r.method === "POST" || b.calendarId) && !b.assignedUserId) return Response.json({ message: "assignedUserId is required on a team calendar when ignoreFreeSlotValidation is true." }, { status: 422 });
    if (r.method === "GET") return Response.json(u.pathname === "/calendars/" ? { calendars: [{ id: "cal-b", name: "Passes" }, { id: "cal-a", name: "Free trials" }, { id: "cal-x", name: "Old", isActive: false }] } : { events: [...events].filter(([, e]) => u.pathname.includes(e.contactId)).map(([id, e]) => ({ id, ...e })) });
    if (r.method === "POST") { if (b.title.startsWith("Nope")) return Response.json({ message: "no" }, { status: 422 }); const n = "ev-" + (events.size + 1); events.set(n, b); if (b.title.startsWith("Lost")) return Response.json({}, { status: 502 }); return Response.json({ id: n }); }
    if (!events.has(id)) return Response.json({ message: "not found" }, { status: 404 }); if (r.method === "DELETE") events.delete(id); else Object.assign(events.get(id)!, b); return Response.json({ id });
  }
  // pretend GoHighLevel and pretend Claude: nothing is sent, everything asked of them is kept to look at (/__sent)
  if (u.host === "services.leadconnectorhq.com") {
    const b = r.method === "GET" ? null : await r.json(); if (String(b?.message).includes("GHL-SAYS-NO")) return Response.json({ message: "no" }, { status: 422 }); if (String(b?.message).includes("GHL-FALLS-OVER")) return Response.json({}, { status: 502 }); if (u.pathname === "/conversations/messages") sent.push(b);
    if (name === "staff") { // a small pretend address book, for tags
      if (u.pathname === "/contacts/search/duplicate") return Response.json({ contact: [...people.values()].find((c) => u.searchParams.get("email") ? c.email === u.searchParams.get("email") : c.phone === u.searchParams.get("number")) ?? null });
      const m = u.pathname.match(/^\/contacts\/([\w@.+-]+)(\/tags)?$/), c = m && people.get(m[1]);
      if (c && m![2] && r.method === "POST") { sent.push({ tagged: c.id, ...b }); if (!c.email.includes("stuck")) c.tags.push(...b.tags); return Response.json({ tags: c.tags }); }
      if (c && r.method === "GET") return Response.json({ contact: c });
      if (u.pathname === "/contacts/" && b.email) people.set("c-" + b.email, { id: "c-" + b.email, email: b.email, firstName: b.firstName, tags: [] });
    }
    return Response.json(u.pathname === "/contacts/" ? { contact: { id: "c-" + (b.phone || b.email) } } : u.pathname === "/conversations/messages" ? { messageId: "m" + sent.length } : {});
  }
  if (u.host === "api.efcaquila.com" || u.host === "api.efcaquila.net") { // pretend EFC, for observations. Like the studio's real key, this one only works on the second address
    sent.push(r.method + " " + u.pathname); if (u.host.endsWith(".com")) return Response.json({ message: "Unauthorized" }, { status: 401 }); if (u.pathname.endsWith("/identity")) return Response.json({ locations: [{ id: "L1" }] });
    if (r.method === "POST" && u.pathname.endsWith("/media")) { const f = (await r.formData()).get("file") as File, x = new Uint8Array(await f.arrayBuffer()), key = r.headers.get("Idempotency-Key"); sent.push({ photo: key, size: x.length, name: f.name, type: f.type });
      return x[2] === 1 ? Response.json({}, { status: 503 }) : x[2] === 2 ? Response.json({}, { status: 400 }) : Response.json({ id: "pic-" + x[2], kind: "image", state: "ready" }, { status: 201 }); }
    if (r.method === "POST") { const b = await r.json(), t = String(b.content), k = r.headers.get("Idempotency-Key"); sent.push({ key: k, ...b });
      if (t.includes("NO-WRITE")) return Response.json({}, { status: 403 }); if (t.includes("EFC-SLOW")) throw new DOMException("Timed out", "TimeoutError");
      return Response.json([{ id: "new1", content: b.content, memberIds: b.memberIds, media: (b.mediaIds || []).map((id: string) => ({ id, kind: "image", state: "ready", url: `https://media.test/${id}.jpg`, thumbnailUrl: `https://media.test/${id}-t.jpg` })), published: b.published || t.includes("AUTO-PUBLISH"), author: { kind: "school", name: "Hub key" }, createdOn: "2026-12-30T03:00:00Z" }], { status: 201 }); }
    if (u.pathname.includes("/no-role/")) return Response.json({ message: "observationsRead" }, { status: 403 }); if (u.pathname.includes("/slow/")) throw new DOMException("Timed out", "TimeoutError");
    return Response.json([{ id: "o1", content: "Great cartwheel", memberIds: ["m1", "other-child"], published: true, author: { kind: "school", name: "Kay Teacher" }, createdOn: "2026-12-01T03:00:00Z", media: [{ kind: "image", state: "ready", url: "https://media.test/a.jpg", thumbnailUrl: "https://media.test/t.jpg", fileName: "a.jpg" }, { kind: "video", state: "processing", url: null }, { kind: "image", state: "ready", url: "javascript:alert(1)" }] }, { id: "o2", content: null, memberIds: ["m1"], published: false, author: { kind: "automated", name: null }, createdOn: "2026-11-01T03:00:00Z", media: [] }]);
  }
  if (u.host === "api.anthropic.com") { const q = await r.json(), t = JSON.stringify(q); sent.push(q); if (t.includes("CLAUDE-SAYS-NO")) return Response.json({ error: { message: "Overloaded" } }, { status: 529 }); if (t.includes("CLAUDE-HANGS")) throw new DOMException("Timed out", "TimeoutError"); if (t.includes("CLAUDE-SLOW")) await new Promise((x) => setTimeout(x, 1500));
    return Response.json({ usage: { input_tokens: 1000, output_tokens: t.includes("CLAUDE-DEAR") ? 200000 : 500 }, content: [{ type: "text", text: JSON.stringify({ strengths: "{child} shone.", working_on: "{child} can stretch.", comment: "Well done {child}!" }) }] }); }
  const D_ = (n: number) => new Date((NOON + n * 86400) * 1000).toISOString().slice(0, 10), leaveOff = Deno.env.get("NO_UNAVAIL") === "1";
  if (u.host === "studio.au.deputy.com") { // pretend Deputy: remembers its shifts; staff records carry a pay rate, which must never come back out
    if (u.pathname === "/api/management/v2/employees") { sent.push({ dep: "GET v2" + u.search }); const l = u.searchParams.get("cursor") ? [{ data: { id: btoa("Employee:12"), jobTitle: null, position: "Front desk" } }] : [{ id: 11, jobTitle: { id: 1, name: "Teacher" }, payRate: 99.55 }]; return Response.json({ result: l, nextCursor: u.searchParams.get("cursor") ? "" : "abc" }); }
    const p = u.pathname.slice(7), b = r.method === "POST" ? await r.json() : null; sent.push({ dep: r.method + " " + p, ...b }); if (r.headers.get("Authorization") !== "Bearer deputy-key") return Response.json({}, { status: 401 });
    if (p === "/me") return Response.json({ Name: "Studio Manager", PayRate: 99.55 });
    const one = p.match(/^\/resource\/Roster\/(\d+)$/); if (one) return rosters.has(+one[1]) ? Response.json(rosters.get(+one[1])) : Response.json({}, { status: 404 });
    if (p === "/supervise/roster/discard") { b.intRosterArray.forEach((i: number) => rosters.delete(i)); return Response.json({}); }
    if (p === "/supervise/roster") { if (s_(b.strComment).includes("DEPUTY-NO")) return Response.json({ error: { message: "Overlaps another shift" } }, { status: 400 }); const id = b.intRosterId || 500 + rosters.size + 1; rosters.set(id, { Id: id, Employee: b.intRosterEmployee, StartTime: b.intStartTimestamp, EndTime: b.intEndTimestamp, Published: !!b.blnPublish, Comment: b.strComment, OperationalUnit: b.intOpunitId, Cost: 123.45 }); return s_(b.strComment).includes("NO-ANSWER") ? new Response("") : Response.json(rosters.get(id)); }
    const q = (p.match(/^\/resource\/(\w+)\/QUERY$/) || [])[1], T: Record<string, Record<string, unknown>[]> = { Employee: [{ Id: 11, DisplayName: "T. Teacher", Contact: 1, Active: true, Role: 50, PayRate: 99.55 }, { Id: 12, DisplayName: "test desk", Contact: 2, Active: true, Role: 51 }, { Id: 13, DisplayName: "Someone Else", Contact: 3, Active: true }], EmployeeAgreement: [{ Id: 1, EmployeeId: 11, Active: true, StartDate: "2020-01-01", Contract: 5, BaseRate: 20 }, { Id: 2, EmployeeId: 11, Active: true, StartDate: "2024-01-01", Contract: 5, BaseRate: 41.37 }, { Id: 3, EmployeeId: 11, Active: true, StartDate: "2099-01-01", Contract: 5, BaseRate: 77 }, { Id: 4, EmployeeId: 12, Active: true, StartDate: "2024-01-01", Contract: 5, BaseRate: null }],
      EmploymentContract: [{ Id: 5, BasePayRule: { Id: 9 } }], PayRules: [{ Id: 9, HourlyRate: 33.333 }, { Id: 10, HourlyRate: 60 }], Contact: [{ Id: 1, Email: "Teacher@Example.com" }, { Id: 2, Mobile: "" }, { Id: 3 }], TrainingModule: [{ Id: 1, Title: "Event team", Cost: 99.55 }, { Id: 2, Title: "Holiday program" }], TrainingRecord: [{ Id: 1, Module: 1, Employee: 11, Active: true, Comment: "private reason" }, { Id: 2, Module: 2, Employee: 11, Active: true, ExpiryDate: "2020-01-01" }, { Id: 3, Module: 2, Employee: 12, Active: false }, { Id: 4, Module: 1, Employee: 12, Active: true, ExpiryDate: D_(30) }], OperationalUnit: [{ Id: 7, OperationalUnitName: "Teaching", Active: true }, { Id: 8, OperationalUnitName: "Parties and Events", Active: true }, { Id: 9, OperationalUnitName: "Admin", Active: true }],
      Leave: [{ Id: 1, Employee: 11, DateStart: D_(10) + "T00:00:00+11:00", DateEnd: D_(11), Status: 1, AllDay: true, Comment: "private reason" }, { Id: 2, Employee: 11, DateStart: D_(20), DateEnd: D_(20), Status: 0, AllDay: true }, { Id: 3, Employee: 11, DateStart: D_(21), DateEnd: D_(21), Status: 3 }, { Id: 4, Employee: 12, DateStart: D_(12), DateEnd: D_(12), Status: 4 }],
      EmployeeAvailability: leaveOff ? [] : [{ Id: 8, Employee: 12, Type: 0, StartTime: NOON + 13 * 86400, EndTime: NOON + 13 * 86400 + 7200, Comment: "private reason" }], Roster: [...rosters.values()] };
    if (q && T[q]) return Response.json(T[q].filter((x) => q !== "Roster" || Object.values(b.search as Record<string, { field: string; type: string; data: unknown }>).every((c) => c.type === "eq" ? x[c.field] === c.data : c.type === "in" ? (c.data as unknown[]).map(Number).includes(Number(x[c.field])) : true)));
  }
  throw new Error("The tests don't go online: " + u.host);
};
const serve = Deno.serve;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: (r: Request) => Promise<Response>) => serve({ port: Number(Deno.env.get("PORT")), hostname: "127.0.0.1", onListen() {} }, (r) => new URL(r.url).pathname === "/__made" ? Response.json([...made.values()]) : new URL(r.url).pathname === "/__arrived" ? (sent.push({ arrived: new URL(r.url).search.slice(1) }), new Response("ok")) : new URL(r.url).pathname === "/__sent" ? Response.json(sent) : h(r));
for (let i = 0; i < 50; i++) { try { await (await real(`http://127.0.0.1:${rest}/`)).body?.cancel(); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
await import(new URL(`../../supabase/functions/${name}/index.ts`, import.meta.url).href);
