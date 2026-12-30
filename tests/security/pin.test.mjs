// Signing in with a mobile and a PIN: the real migrations and the real staff-pin function, with a pretend sign-in service and a pretend GHL. Run: npm run test:security
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const sql = q => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(), U = x => '00000000-0000-0000-0000-0000000000' + x;
const as = (who, q) => sql(`set role ${who ? 'authenticated' : 'anon'}; ${who ? `set request.jwt.claims='{"sub":"${U(who)}","role":"authenticated"}';` : ''} ${q}`), no = (who, q, re) => assert.throws(() => as(who, q), e => re.test(e.stderr.toString()) || assert.fail(e.stderr.toString()));
const OWNER = 'a1', MANAGER = 'a2', DESK = 'a3', TEACHER = 'a4', URL_ = 'http://127.0.0.1:' + (8700 + Number(env.PGPORT) % 90), T = U('b4'), D = U('b3'), NEW = U('b6');
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), token = who => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', sub: U(who) }); return h + '.' + createHmac('sha256', 'local-test-secret-local-test-secret-1234').update(h).digest('base64url'); };
let ip = 0; const call = (b, { who, from = '10.0.0.' + ++ip } = {}) => fetch(URL_, { method: 'POST', body: JSON.stringify(b), headers: { 'cf-connecting-ip': from, ...(who ? { Authorization: 'Bearer ' + token(who) } : {}) } }).then(r => r.json());
const go = (mobile, pin, o) => call({ mobile, pin }, o), sent = () => fetch(URL_ + '/__sent').then(r => r.json()), sub = r => JSON.parse(Buffer.from(r.session.access_token.split('.')[1], 'base64url')).sub;
const WRONG = 'That mobile and PIN don\'t match.';
let p, log = '';
before(async () => {
  execFileSync(here + 'db.sh', { env, stdio: 'ignore' });
  p = spawn(process.env.DENO || 'deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', here + 'fn-host.ts', 'staff-pin'], { env: { ...env, PORT: URL_.split(':')[2], GHL_TOKEN: 'fake', GHL_LOCATION_ID: 'fake' }, cwd: here });
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  for (let i = 0; i < 100 && p.exitCode === null; i++) { try { await fetch(URL_ + '/__sent'); return; } catch { await new Promise(r => setTimeout(r, 300)); } } throw new Error('did not start: ' + log);
});
after(() => p?.kill());
beforeEach(() => sql(`delete from private.pin_locks; delete from private.pin_tries; delete from private.staff_pins; delete from private.pin_links; delete from settings where key = 'access'; update staff set mobile = null where id = '${NEW}'`));

test('the right mobile and PIN sign in as that person, however the mobile is typed', async () => {
  as(OWNER, `select pin_set('${T}', '2580')`);
  for (const m of ['0400000004', '0400 000 004', '+61 400 000 004', '400000004']) { const r = await go(m, '2580'); assert.ok(r.ok, JSON.stringify(r)); assert.equal(sub(r), U(TEACHER)); }
  assert.deepEqual(Object.keys(await go('0400000004', '2580')).sort(), ['ok', 'session'], 'nothing else comes back');
});
test('a wrong PIN, a stranger\'s mobile, no PIN yet and someone switched off all get the same answer', async () => {
  as(OWNER, `select pin_set('${T}', '2580')`); for (const [m, x] of [['0400000004', '2581'], ['0499999999', '2580'], ['0400000003', '2580'], ['', ''], ['0400000004', '25801']]) assert.deepEqual(await go(m, x), { ok: false, error: WRONG });
  sql(`update staff set active = false where id = '${T}'`); try { assert.deepEqual(await go('0400000004', '2580'), { ok: false, error: WRONG }); } finally { sql(`update staff set active = true where id = '${T}'`); }
});
test('5 wrong tries lock that mobile, even for the right PIN, and only that mobile; it opens again after', async () => {
  as(OWNER, `select pin_set('${T}', '2580'), pin_set('${D}', '1470')`); for (let i = 0; i < 4; i++) assert.equal((await go('0400000004', '9999')).error, WRONG);
  assert.match((await go('0400000004', '9998')).error, /Too many wrong tries. Wait 15 minutes/); assert.match((await go('0400000004', '2580')).error, /Too many/); assert.ok((await go('0400000003', '1470')).ok);
  sql("update private.pin_locks set locked_until = now() - interval '1 second'"); assert.ok((await go('0400000004', '2580')).ok); assert.equal(sql('select count(*) from private.pin_locks'), '0', 'a right PIN starts the count again');
});
test('it locks for longer each time: 15 minutes, 1, 4, 16 then 24 hours', () => {
  const out = []; for (let i = 1; i <= 30; i++) { sql(`select pin_try('0400000004', '9999', 'v${i}')`); if (i % 5 === 0) { out.push(+sql("select round(extract(epoch from locked_until - now()) / 60) from private.pin_locks")); sql("update private.pin_locks set locked_until = now() - interval '1 second'"); } }
  assert.deepEqual(out, [15, 60, 240, 960, 1440, 1440]);
});
test('30 tries at the same moment: only 5 are checked', async () => {
  as(OWNER, `select pin_set('${T}', '2580')`); const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => go('0400000004', String(3000 + i)))); assert.equal(rs.filter(r => r.ok).length, 0); assert.equal(sql('select failed from private.pin_locks'), '5'); assert.match((await go('0400000004', '2580')).error, /Too many/);
});
test('one place can only try 60 times an hour, across every mobile', async () => {
  as(OWNER, `select pin_set('${T}', '2580')`); await go('0499000000', '1111', { from: '9.9.9.9' }); sql('update private.pin_tries set n = 60'); assert.match((await go('0400000004', '2580', { from: '9.9.9.9' })).error, /Too many tries from here/); assert.ok((await go('0400000004', '2580')).ok);
  assert.equal(sql("select count(*) from private.pin_tries where visitor like '%9.9%'"), '0', 'the address itself is not kept');
});
test('a first sign-in: with an email they get that login; with only a mobile they get one of their own', async () => {
  sql(`update staff set mobile = '0400000006' where id = '${NEW}'`); as(OWNER, `select pin_set('${NEW}', '3690')`); const before = (await sent()).length, r = await go('0400000006', '3690'); assert.ok(r.ok, JSON.stringify(r)); assert.equal(sub(r), U('a6'));
  // that login was started but never confirmed (it could be someone else's), so its password is replaced before it's used
  const made = (await sent()).slice(before), put = made.findIndex(x => x.auth === 'PUT admin/users/' + U('a6')); assert.ok(put > 0 && made[put].password.length > 30); assert.ok(made.findLastIndex(x => x.auth === 'POST admin/generate_link') > put);
  assert.equal(sql(`select user_id from staff where id = '${NEW}'`), U('a6'));
  const id = as(OWNER, "insert into staff (name, mobile, role) values ('Mo Bile', '0400 000 009', 'teacher') returning id"); as(OWNER, `select pin_set('${id}', '3690')`); const q = await go('0400000009', '3690'); assert.ok(q.ok, JSON.stringify(q)); assert.equal(sql(`select user_id from staff where id = '${id}'`), sub(q)); assert.equal(sub(await go('0400000009', '3690')), sub(q)); assert.equal(sql(`select email from auth.users where id = '${sub(q)}'`), `staff-${id}@pin.invalid`);
});
test('the PIN is kept only as a hash, and nobody signed in or not can reach any of it', () => {
  as(OWNER, `select pin_set('${T}', '2580'), pin_set('${D}', '2580')`); const h = sql('select hash from private.staff_pins').split('\n'); assert.match(h[0], /^\$2[abxy]\$10\$/); assert.notEqual(h[0], h[1]); assert.equal(sql("select count(*) from audit where detail::text like '%2580%'"), '0');
  for (const w of [null, OWNER, TEACHER]) { for (const t of ['staff_pins', 'pin_key', 'pin_links', 'pin_locks']) no(w, `select * from private.${t}`, /permission denied/); for (const f of ["pin_try('0400000004','2580','v')", `pin_linked('${T}','${U('a5')}')`]) no(w, 'select public.' + f, /permission denied/); }
  assert.doesNotMatch(as(OWNER, 'select staff_access()'), /\$2|2580/); no(null, 'select staff_access()', /permission denied/); no(null, `select pin_set('${T}','2580')`, /permission denied/);
});
test('easy PINs are refused', () => { for (const x of ['1111', '1234', '4321', '7890', '123456', '654321', '000000', '0004']) no(OWNER, `select pin_set('${T}', '${x}')`, /too easy/); for (const x of ['', '123', '12345', '1234567', 'abcd']) no(OWNER, `select pin_set('${T}', '${x}')`, /4 or 6 digits/); no(OWNER, `select pin_set('${NEW}', '2580')`, /mobile first/); });
test('who can set whose PIN: your own, an owner anyone\'s, a manager only people who can\'t do more than they can', () => {
  as(TEACHER, `select pin_set('${T}', '2580')`); no(TEACHER, `select pin_set('${D}', '2580')`, /Only an owner/); no(DESK, `select pin_link('${T}')`, /Only an owner/); no('a5', `select pin_set('${T}', '2580')`, /Only an owner/);
  as(MANAGER, `select pin_set('${T}', '2580'), pin_link('${D}')`); no(MANAGER, `select pin_set('${U('b1')}', '2580')`, /Only an owner/); no(MANAGER, `select pin_link('${U('b1')}')`, /Only an owner/);
  sql(`insert into settings values ('access', '{"memberships.holds_approve":{"${T}":"write"}}')`); no(MANAGER, `select pin_set('${T}', '2580')`, /Only an owner/); no(MANAGER, `update staff set mobile = '0400000044' where id = '${T}'`, /Only an owner/); as(OWNER, `select pin_set('${T}', '2580')`);
  sql(`update settings set value = '{"*":{"${T}":"none"}}' where key = 'access'`); as(MANAGER, `select pin_set('${T}', '2580')`); sql(`update settings set value = jsonb_build_object('*', (select jsonb_object_agg(id::text, 'none') from staff where user_id = '${U('a2')}')) where key = 'access'`); no(MANAGER, `select pin_set('${T}', '2580')`, /Only an owner/); // a manager who starts with nothing looks after nobody
});
test('nobody can point someone else\'s sign-in at themselves', () => {
  no(MANAGER, `update staff set user_id = '${U('a5')}' where id = '${T}'`, /Only an owner/); no(MANAGER, `update staff set email = 'stranger@example.com' where id = '${U('b1')}'`, /Only an owner/); no(OWNER, `update staff set mobile = '+61 400 000 004' where id = '${D}'`, /already has that mobile/); as(MANAGER, `update staff set mobile = '0400000004' where id = '${T}'`);
});
test('the link: shows only a first name, works once, runs out, and a new one replaces it', async () => {
  const a = as(OWNER, `select pin_link('${T}')`), b = as(OWNER, `select pin_link('${T}')`), use = (t, x) => JSON.parse(as(null, `select pin_choose('${t}'${x ? `, '${x}'` : ''})`)); assert.equal(b.length, 48); assert.equal(use(a).ok, false); assert.deepEqual(use(b), { ok: true, name: 'Test' });
  assert.match(use(b, '1234').error, /too easy/); assert.ok(use(b, '2580').ok); assert.equal(use(b, '3690').gone, true); assert.ok((await go('0400000004', '2580')).ok); for (const t of ['', 'x', '%', b.slice(0, 47)]) assert.equal(use(t).ok, false);
  const c = as(OWNER, `select pin_link('${T}')`); sql("update private.pin_links set expires = now()"); assert.equal(use(c).gone, true); assert.equal(sql(`select count(*) from private.pin_links where hash = '${c}'`), '0', 'the link itself is not kept');
});
test('texting the link: once, to that person, within the daily limits, and never by someone who may not', async () => {
  const n = async () => (await sent()).filter(x => x.message), c = (await n()).length; for (const who of [undefined, TEACHER, DESK, 'a5']) assert.equal((await call({ act: 'text', staff: T }, { who })).ok, false); assert.equal((await n()).length, c); assert.equal(sql('select count(*) from private.pin_links'), '0');
  const r = await call({ act: 'text', staff: T }, { who: OWNER }); assert.ok(r.ok, JSON.stringify(r)); assert.deepEqual(Object.keys(r), ['ok']); const m = (await n()).slice(c); assert.equal(m.length, 1); assert.match(m[0].message, /^Ascendance: Hi Test, choose your staff PIN for the hub here: https:\/\/hub\.ascendance-online\.com\/pin\/#[0-9a-f]{48} The link works once and runs out in 3 days\.$/); assert.ok(m[0].message.length <= 306);
  assert.equal(JSON.parse(as(null, `select pin_choose('${m[0].message.match(/#(\w+)/)[1]}')`)).ok, true); assert.equal(sql("select count(*) from private.usage where kind = 'text' and state = 'done'"), '1');
  sql("insert into private.usage (kind, staff_id, state) select 'text', null, 'done' from generate_series(1, 100)"); try { assert.match((await call({ act: 'text', staff: T }, { who: OWNER })).error, /daily limit/); assert.equal((await n()).length, c + 1); } finally { sql('delete from private.usage'); }
});
test('the Inbox never shows a PIN link', () => { const t = 'here: https://hub.ascendance-online.com/pin/#' + 'ab12'.repeat(12) + ' The link'; sql(`insert into msg_messages (id, conv_id, dir, channel, body, at) values ('pinm', 't1', 'out', 'sms', '${t}', now()); update msg_threads set last_body = '${t}' where id = 't1'`); for (const q of ["select body from msg_messages where id = 'pinm'", "select last_body from msg_threads where id = 't1'"]) assert.equal(sql(q), 'here: https://hub.ascendance-online.com/pin/ (private link) The link'); });
test('nothing private is written to the logs', () => assert.doesNotMatch(log, /2580|3690|04\d{8}|example\.com|#[0-9a-f]{20}/));
