// Free trials and class passes going into the GHL calendar: the real ghl function on the test database, with a pretend GHL. Nothing is sent.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { spawn, execFileSync } from 'node:child_process'; import { createHmac } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const sec = fileURLToPath(new URL('../security/', import.meta.url)), env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' }, G = 'http://127.0.0.1:8835';
const sql = q => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(), U = x => '00000000-0000-0000-0000-0000000000' + x;
const b = x => Buffer.from(x).toString('base64url'), token = sub => { const h = b('{"alg":"HS256","typ":"JWT"}') + '.' + b(JSON.stringify({ role: 'authenticated', sub: U(sub) })); return h + '.' + createHmac('sha256', 'local-test-secret-local-test-secret-1234').update(h).digest('base64url'); };
const post = (body, who) => fetch(G, { method: 'POST', body: JSON.stringify(body), headers: who ? { Authorization: 'Bearer ' + token(who) } : {} }).then(r => r.json());
const cal = async () => (await fetch(G + '/__sent').then(r => r.json())).filter(x => x.cal);
const tick = async () => { const n = (await cal()).length, r = await post({ cron: sql('select k from private.cron_key') }); assert.ok(r.ok && !r.calendar.error, JSON.stringify(r)); return (await cal()).slice(n); };
const set = v => sql(`insert into settings (key,value) values ('ghl','${JSON.stringify(v)}') on conflict (key) do update set value=excluded.value`), later = () => sql('update private.ghl_events set next_at = now()');
let p, C, D, T, mob = 100;
const add = (child, o = {}) => sql(`insert into pass_requests (kind, parent_first, parent_last, mobile, email, child_first, class_id, start_date, pay_status, amount, wait) values ('${o.kind || 'one'}', 'Cat', 'Zed', '0422000${++mob}', 'cat${mob}@example.com', '${child}', ${o.cls === null ? 'null' : `'${C}'`}, '${o.date || D}', ${o.pay ? `'${o.pay}'` : 'null'}, ${o.pay ? 35 : 'null'}, ${!!o.wait}) returning id`);
before(async () => {
  execFileSync(sec + 'db.sh', { env, stdio: 'ignore' }); let log = '';
  p = spawn(process.env.DENO || 'deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', sec + 'fn-host.ts', 'ghl'], { env: { ...env, PORT: '8835', GHL_TOKEN: 'fake', GHL_LOCATION_ID: 'fake' }, cwd: sec }); p.stderr.on('data', d => log += d);
  let up = false; for (let i = 0; i < 100 && p.exitCode === null && !up; i++) { try { await fetch(G + '/__sent'); up = true; } catch { await new Promise(r => setTimeout(r, 300)); } } if (!up) throw new Error('did not start: ' + log);
  sql('delete from trials; delete from pass_requests'); C = sql("select id from classes where active and age_group = 'shining' order by id limit 1"); T = sql(`select name || '|' || to_char(start_time,'HH24:MI') || '|' || to_char(end_time,'HH24:MI') from classes where id='${C}'`).split('|');
  D = sql(`select d::date from classes c, generate_series(syd_today()+7, syd_today()+13, '1 day') d where c.id='${C}' and extract(isodow from d)-1 = c.day`);
});
after(() => p?.kill());

test('nothing goes in until a calendar is chosen', async () => { set({}); add('Early', { date: '2020-01-06' }); add('Kit'); assert.equal((await tick()).length, 0); });
test('a free trial goes in once, at the class time in Sydney, and GHL texts nobody', async () => {
  set({ cals: { shining: 'cal-a', future: 'cal-b' }, cal_one: 'old', cal_pass: 'old' }); const [x, ...more] = await tick(); assert.equal(more.length, 0, 'one booking, and none from the past');
  assert.equal(x.cal, 'POST'); assert.equal(x.calendarId, 'cal-a'); assert.equal(x.title, `Kit - ${T[0]} (free trial)`); assert.ok(x.startTime.startsWith(`${D}T${T[1]}:00+1`), x.startTime); assert.ok(x.endTime.startsWith(`${D}T${T[2]}:00+1`)); assert.equal(x.toNotify, false); assert.equal(x.appointmentStatus, 'confirmed'); assert.ok(x.contactId); assert.equal(x.assignedUserId, 'u-cal-a', 'the calendar\'s main team member');
  assert.equal((await tick()).length, 0, 'not twice'); });
test('a class pass goes in once it is paid, or straight away when it is paid at the studio', async () => {
  const id = add('Payer', { kind: 'pass', pay: 'pending' }); add('Studio', { kind: 'pass', pay: 'studio' }); add('Waiter', { kind: 'pass', wait: true }); add('Unsure', { kind: 'pass', cls: null });
  let r = await tick(); assert.deepEqual(r.map(x => x.title.split(' ')[0]), ['Studio']); assert.equal(r[0].calendarId, 'cal-a'); assert.match(r[0].title, /\(class pass\)$/);
  sql(`update pass_requests set pay_status='paid' where id='${id}'`); r = await tick(); assert.deepEqual(r.map(x => x.title.split(' ')[0]), ['Payer']); });
test('staff booking it doesn\'t add a second one; moving it moves it; calling it off cancels it', async () => {
  const id = add('Mover'), [x] = await tick(), stu = sql('select id from students order by id limit 1'), fam = sql(`select family_id from students where id='${stu}'`);
  const t = sql(`insert into trials (family_id, student_id, first_class_id, pass_start, pass_end) values ('${fam}','${stu}','${C}','${D}','${D}') returning id`); sql(`update pass_requests set status='booked', trial_id='${t}' where id='${id}'`); assert.equal((await tick()).length, 0);
  const D2 = sql(`select date '${D}' + 7`); sql(`update trials set pass_start='${D2}', pass_end='${D2}' where id='${t}'`); const [m] = await tick(); assert.equal(m.cal, 'PUT'); assert.ok(m.startTime.startsWith(D2)); assert.equal(m.toNotify, false); assert.ok(x);
  sql(`update trials set status='not_joining' where id='${t}'`); const [c] = await tick(); assert.deepEqual([c.cal, c.id, c.appointmentStatus], ['PUT', m.id, 'cancelled']); assert.equal((await tick()).length, 0); });
test('a trial staff book by phone goes in too, and leaves if the booking is deleted', async () => {
  const stu = sql('select id from students order by id desc limit 1'), fam = sql(`select family_id from students where id='${stu}'`), t = sql(`insert into trials (family_id, student_id, first_class_id, pass_start, pass_end) values ('${fam}','${stu}','${C}','${D}',date '${D}'+6) returning id`);
  const [x] = await tick(); assert.equal(x.cal, 'POST'); assert.equal(x.calendarId, 'cal-a'); sql(`delete from trials where id='${t}'`); const [d] = await tick(); assert.equal(d.cal, 'DELETE'); assert.equal((await tick()).length, 0); });
test('declining a website booking cancels it', async () => { const id = add('Decline'); await tick(); sql(`update pass_requests set status='declined' where id='${id}'`); const [x] = await tick(); assert.equal(x.appointmentStatus, 'cancelled'); });
test('when GHL saves it but its answer is lost, the next try finds it', async () => { add('Lost'); assert.equal((await tick()).length, 1); assert.equal((await tick()).length, 0, 'waits before trying again'); later(); assert.equal((await tick()).length, 0, 'no second booking'); assert.equal(sql("select count(*) from private.ghl_events where state='on' and error is null and tries=0 and key in (select 'r:'||id from pass_requests where child_first='Lost')"), '1'); });
test('when GHL keeps saying no, it stops after five tries and staff get a to-do', async () => {
  add('Nope'); for (let i = 0; i < 7; i++) { await tick(); later(); } assert.equal((await cal()).filter(x => x.title?.startsWith('Nope')).length, 5); const t = sql("select title from tasks where title like '%Nope%'").split('\n'); assert.equal(t.length, 1); assert.match(t[0], /^Add to the GHL calendar by hand: Nope's free trial, .*, \w+ \d+ \w+, \d+:\d\d[ap]m\. GHL 422/); });
test('staff with the GHL permission can list the calendars; nobody signed in can use the timer\'s functions', async () => {
  assert.deepEqual((await post({ act: 'calendars' }, 'a1')).list, [{ id: 'cal-a', name: 'Free trials' }, { id: 'cal-b', name: 'Passes' }]); assert.equal((await post({ act: 'calendars' }, 'a5')).ok, false); assert.equal((await post({ act: 'calendars' })).ok, false);
  for (const r of ['anon', 'authenticated']) for (const q of ['select ghl_cal_due()', "select ghl_cal_try('x')", "select ghl_cal_failed('x','y','z',null)", "select ghl_cal_done('x','on','e','c',now(),null)", 'select * from private.ghl_events']) assert.throws(() => sql(`set role ${r}; ${q}`), /permission denied/); });
test('each program has its own calendar; in a class for several, the school year decides', async () => {
  const P = (g, y) => sql(`select ghl_cal_program('${g}', ${y ? `'${y}'` : 'null'})`);
  assert.deepEqual(['tiny', 'shooting', 'shining', 'future', 'all'].map(g => P(g, '12')), ['tiny', 'shooting', 'shining', 'future', 'all']);
  assert.deepEqual(['Pre', 'K', '2', '3', '5', '6', '8', '9', '12', '', 'x'].map(y => P('open', y)), ['tiny', 'shooting', 'shooting', 'shining', 'shining', 'future', 'future', 'all', 'all', 'shooting', 'shooting']);
  assert.deepEqual([P('futureall', '7'), P('futureall', '10'), P('futureall'), P('y3to12', '4'), P('y3to12')], ['future', 'all', 'future', 'shining', 'shining']);
  const mixed = sql("select id from classes where active and age_group='futureall' order by id limit 1"), d = sql(`select d::date from classes c, generate_series(syd_today()+7, syd_today()+13, '1 day') d where c.id='${mixed}' and extract(isodow from d)-1 = c.day`);
  const go = (n, y) => { const id = add(n); sql(`update pass_requests set class_id='${mixed}', start_date='${d}', school_year='${y}' where id='${id}'`); return id; };
  go('Seven', '7'); const id = go('Ten', '10'); let r = await tick(); assert.deepEqual(r.map(x => [x.title.split(' ')[0], x.calendarId]), [['Seven', 'cal-b']], 'All Stars has no calendar chosen, so Ten waits');
  set({ cals: { shining: 'cal-a', future: 'cal-b', all: 'cal-c' } }); [r] = await tick(); assert.deepEqual([r.calendarId, r.assignedUserId], ['cal-c', 'u-only']);
  sql(`update pass_requests set class_id='${C}', start_date='${D}' where id='${id}'`); [r] = await tick(); assert.deepEqual([r.cal, r.calendarId, r.assignedUserId], ['PUT', 'cal-a', 'u-cal-a'], 'changed to a Shining Stars class, so it changes calendar too'); });
test('the timer keeps a copy of the calendar names', () => assert.equal(sql("select value->'list' from settings where key='ghl_cals'"), '[{"id": "cal-a", "name": "Free trials"}, {"id": "cal-b", "name": "Passes"}]'));
