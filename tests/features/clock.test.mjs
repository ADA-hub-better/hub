// Clocking in and out: the database rules (0071) with a fixed clock, then My Day and the check-in tablet on the demo hub. Run: npm run test:features
import { test, before, after, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' }, q = s => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', s], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const U = x => '00000000-0000-0000-0000-0000000000' + x, OWNER = 'b1', MANAGER = 'b2', DESK = 'b3', TEACHER = 'b4', SH = 'd9', SH2 = 'da';
const as = (who, sql) => q(`set role authenticated; set request.jwt.claims = '{"sub":"${U(who.replace('b', 'a'))}","role":"authenticated"}'; ${sql}`), J = (who, sql) => JSON.parse(as(who, sql));
const clock = t => q(`create or replace function private.clock_now() returns timestamptz language sql stable as $$ select '2027-03-10 ${t} Australia/Sydney'::timestamptz $$`);
const shift = (id, who, a, b) => q(`insert into shifts (id, staff_id, date, start_time, end_time) values ('${U(id)}', '${U(who)}', '2027-03-10', '${a}', '${b}')`);
const published = () => q("select count(*) from information_schema.columns where table_name = 'shifts' and column_name = 'status'") === '1' && q("update shifts set status = 'published'");
const me = (who, op, why) => J(who, `select clock_me('${op}'${why ? `, '${why}'` : ''})`), tab = (who, o) => J(who, `select clock_tablet('${JSON.stringify({ op: 'in', ...o, staff: U(o.staff), ...(o.mgr ? { mgr: U(o.mgr) } : {}), ...(o.cover ? { cover: U(o.cover) } : {}) })}'::jsonb)`);
const entry = who => q(`select concat_ws('|', to_char(clock_in at time zone 'Australia/Sydney', 'HH24:MI'), coalesce(to_char(clock_out at time zone 'Australia/Sydney', 'HH24:MI'), 'open'), coalesce(right(shift_id::text, 2), 'none'), coalesce(flag, 'ok')) from time_entries where staff_id = '${U(who)}' order by clock_in desc limit 1`);
let b, web;
before(async () => { execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'ignore' }); web = await serve(); b = await chromium.launch();
  for (const [w, p] of [[OWNER, '1470'], [MANAGER, '2580'], [DESK, '3691'], [TEACHER, '1593']]) as(OWNER, `select pin_set('${U(w)}', '${p}')`); });
after(async () => { await b?.close(); web?.close(); });
beforeEach(() => { q("delete from time_entries; delete from shifts; delete from private.pin_locks; delete from private.pin_tries; delete from settings where key = 'access'; delete from audit where action like 'clock%'"); shift(SH, TEACHER, '15:30', '19:30'); published(); clock('15:20'); });

test('nobody can write their own hours directly; someone who looks after hours can', () => {
  me(TEACHER, 'in'); assert.throws(() => as(TEACHER, `insert into time_entries (staff_id, clock_in) values ('${U(TEACHER)}', '2027-03-10 08:00+11')`), /row-level security/);
  as(TEACHER, "update time_entries set clock_in = '2027-03-10 08:00+11'"); assert.equal(entry(TEACHER), '15:20|open|d9|ok', 'not changed');
  as(MANAGER, "update time_entries set clock_in = '2027-03-10 15:30+11'"); assert.equal(entry(TEACHER), '15:30|open|d9|ok'); });
test('My Day: in from 30 minutes before, linked to the shift, once, then out', () => {
  clock('14:30'); assert.match(me(TEACHER, 'in').error, /3:30pm. You can clock in from 3:00pm/); clock('15:20'); assert.ok(me(TEACHER, 'in').ok); assert.match(me(TEACHER, 'in').msg, /already/); assert.equal(q('select count(*) from time_entries'), '1');
  clock('19:35'); assert.equal(me(TEACHER, 'out').msg, 'Clocked out at 7:35pm.'); assert.equal(entry(TEACHER), '15:20|19:35|d9|ok'); assert.equal(me(TEACHER, 'out').ok, false); });
test('My Day: past the finish it asks; forgot ends at the rostered time, later is marked for a manager', () => {
  me(TEACHER, 'in'); clock('20:15'); const r = me(TEACHER, 'out'); assert.ok(r.ask); assert.equal(r.end, '7:30pm'); assert.equal(entry(TEACHER), '15:20|open|d9|ok');
  me(TEACHER, 'out', 'forgot'); assert.equal(entry(TEACHER), '15:20|19:30|d9|ok'); q("update time_entries set clock_out = null, note = null"); me(TEACHER, 'out', 'extended'); assert.equal(entry(TEACHER), '15:20|20:15|d9|over'); assert.equal(q('select end_time from shifts'), '19:30:00', 'the roster is not changed without a manager'); });
test('not on the roster is marked, and an old clock-in left open does not get in the way', () => {
  assert.match(me(DESK, 'in').msg, /manager will check/); assert.equal(entry(DESK), '15:20|open|none|unrostered');
  q(`insert into time_entries (staff_id, clock_in) values ('${U(TEACHER)}', '2027-03-09 15:30+11')`); assert.ok(me(TEACHER, 'in').ok); assert.equal(entry(TEACHER), '15:20|open|d9|ok'); });
test('the tablet: your own PIN, on your shift only', () => {
  assert.equal(tab(DESK, { staff: TEACHER, pin: '3691' }).pin, "That PIN isn't right.", "someone else's PIN"); assert.equal(entry(TEACHER), '');
  assert.match(tab(DESK, { staff: TEACHER, pin: '1593' }).msg, /Clocked in at 3:20pm, on until 7:30pm/); assert.match(tab(DESK, { staff: DESK, pin: '3691' }).error, /manager needs/); assert.equal(entry(DESK), '');
  assert.match(tab(DESK, { staff: TEACHER, op: 'out', pin: '1593' }).msg, /Clocked out/); });
test('the tablet: five wrong PINs lock it, even for the right one', () => { for (let i = 0; i < 5; i++) tab(DESK, { staff: TEACHER, pin: '9999' }); assert.match(tab(DESK, { staff: TEACHER, pin: '1593' }).pin, /Too many wrong tries. Wait 15 minutes\./); });
test('the tablet: covering a shift moves it, and a shift someone has started cannot be taken', () => {
  assert.match(tab(OWNER, { staff: DESK, pin: '3691', cover: SH }).msg, /covering Test Teacher/); assert.equal(q(`select right(staff_id::text, 2) from shifts`), 'b3'); assert.equal(entry(DESK), '15:20|open|d9|ok');
  assert.match(tab(OWNER, { staff: MANAGER, pin: '2580', cover: SH }).error, /can't be taken over/); });
test('the tablet: only a manager can clock others, add an extra shift or extend one', () => {
  assert.match(tab(OWNER, { staff: TEACHER, mgr: DESK, pin: '3691' }).error, /Only a manager/); assert.ok(tab(OWNER, { staff: DESK, mgr: MANAGER, pin: '2580', check: true }).ok); assert.equal(entry(DESK), '', 'only checked');
  assert.ok(tab(OWNER, { staff: DESK, mgr: MANAGER, pin: '2580', start: '2027-03-10T15:00:00+11:00', until: '2027-03-10T18:00:00+11:00' }).ok); assert.match(entry(DESK), /^15:00\|open\|..\|ok$/); assert.equal(q(`select start_time || ' ' || end_time from shifts where staff_id = '${U(DESK)}'`), '15:00:00 18:00:00');
  clock('18:40'); assert.match(tab(OWNER, { staff: DESK, op: 'out', pin: '3691', why: 'extended' }).error, /manager needs/); assert.ok(tab(OWNER, { staff: DESK, op: 'out', mgr: MANAGER, pin: '2580', why: 'extended' }).ok); assert.equal(q(`select end_time from shifts where staff_id = '${U(DESK)}'`), '18:40:00'); assert.match(entry(DESK), /18:40\|..\|ok$/);
  assert.match(tab(OWNER, { staff: DESK, mgr: MANAGER, pin: '2580', start: '2027-03-10T17:00:00+11:00' }).error, /already clocked in for part/);
  assert.equal(q("select count(*) from audit where action in ('clock_extra','clock_extend') and by = '" + U(MANAGER) + "'"), '2'); });
test('the tablet: someone with a shift but no hub sign-in is clocked by a manager, and nobody else switched off shows', () => {
  q(`update staff set active = false where id in ('${U(TEACHER)}', '${U(DESK)}')`); try { const L = J(OWNER, 'select clock_board()').people, t = L.find(x => x.id === U(TEACHER)); assert.equal(t.pin, false); assert.ok(!L.some(x => x.id === U(DESK)));
    assert.match(tab(OWNER, { staff: TEACHER, pin: '1593' }).error, /manager needs/); assert.match(tab(OWNER, { staff: DESK, mgr: MANAGER, pin: '2580' }).error, /isn't on the staff list/); assert.ok(tab(OWNER, { staff: TEACHER, mgr: MANAGER, pin: '2580' }).ok); assert.equal(entry(TEACHER), '15:20|open|d9|ok'); } finally { q('update staff set active = true'); } });
test('permissions: each one is its own switch', () => {
  const set = o => q(`delete from settings where key = 'access'; insert into settings values ('access', '${JSON.stringify(o)}')`);
  set({ 'roster.clock': { teacher: 'none' }, 'roster.clockfor': { admin: 'none', desk: 'write' }, 'timetable.kiosk': { teacher: 'none' } });
  assert.equal(me(TEACHER, 'in').ok, false); assert.equal(J(TEACHER, 'select clock_board()').ok, false); assert.equal(tab(TEACHER, { staff: DESK, pin: '3691' }).ok, false); assert.match(tab(OWNER, { staff: TEACHER, pin: '1593' }).error, /isn't switched on/);
  assert.match(tab(OWNER, { staff: TEACHER, mgr: MANAGER, pin: '2580' }).error, /Only a manager/); assert.ok(tab(OWNER, { staff: TEACHER, mgr: DESK, pin: '3691' }).ok); });
test('clock times of others only go to people who can see hours, and nothing here carries money or PINs', () => {
  me(TEACHER, 'in'); shift(SH2, DESK, '15:00', '19:00'); published();
  const seen = w => J(w, 'select clock_day()').team.find(x => x.shift === U(SH)); assert.deepEqual(Object.keys(seen(DESK)).sort(), ['in', 'shift']); assert.ok(seen(DESK).in); assert.ok(seen(MANAGER).arrived);
  const board = w => J(w, 'select clock_board()'), t = x => x.people.find(p => p.id === U(TEACHER)); assert.equal('since' in t(board(DESK)), false); assert.ok(t(board(MANAGER)).since);
  assert.ok(!/pay|rate|wage|salary|cost|hash|mobile|email/i.test(JSON.stringify([board(OWNER), J(OWNER, 'select clock_day()')]))); 
  assert.throws(() => q("set role anon; select clock_board()"), /permission denied/); assert.throws(() => as(OWNER, `select private.clock_of('${U(DESK)}')`), /permission denied/); });
test('a roster still being written is nobody\'s shift', { skip: false }, () => {
  const own = q("select count(*) from information_schema.columns where table_name = 'shifts' and column_name = 'status'") === '1'; if (!own) q("alter table shifts add column status text default 'published'");
  try { q("update shifts set status = 'draft'"); assert.equal(J(DESK, 'select clock_board()').cover.length, 0); assert.match(me(TEACHER, 'in').msg, /aren't on the roster/); } finally { if (!own) q('alter table shifts drop column status'); } });

// ---- the screens
const open = async (at, { role = 'owner', size = { width: 1180, height: 820 }, hash = '#/today', access, pin } = {}) => {
  const c = await b.newContext({ viewport: size, timezoneId: 'Australia/Sydney' }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await p.clock.install({ time: new Date(`2027-03-10T${at}:00+11:00`) });
  await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); await p.evaluate(({ role, access, pin }) => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)), d = '2027-03-10', s = (id, staff_id, date, a, z, note) => ({ id, staff_id, date, start_time: a, end_time: z, note, class_ids: [], status: 'published' });
    D.staff = [{ ...D.staff[0], id: 'me', name: 'Olive Owner', role: 'owner' }, { ...D.staff[0], id: 'tess', name: 'Tess Teacher', role: 'teacher', email: 't@example.com' }, { ...D.staff[0], id: 'max', name: 'Max Manager', role: 'admin', email: 'm@example.com' }]; D.staff[0].role = role;
    D.shifts = [s('s1', 'me', d, '15:30', '19:30', 'Front desk'), s('s2', 'tess', d, '15:30', '20:00'), s('s3', 'me', '2027-03-12', '15:30', '19:30'), { ...s('s4', 'me', '2027-03-11', '09:00', '10:00'), status: 'draft' }]; D.shifts[0].class_ids = D.classes.filter(c => c.day === 2 && c.start_time >= '15:30').slice(0, 2).map(c => c.id); D.time_entries = []; D.settings = D.settings.filter(x => x.key !== 'access').concat(access ? { key: 'access', value: access } : []); if (pin) D.settings.find(x => x.key === 'studio').value.kiosk_pin = pin;
    localStorage.setItem(k, JSON.stringify(D)); }, { role, access, pin });
  await p.goto(web.url + '/?demo=1' + hash); await p.reload(); await p.waitForSelector(hash === '#/kiosk' ? '.kio' : '#main'); await p.clock.runFor(500); return p; };
const D = p => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))));
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
const type = async (p, w) => { for (const k of w) await p.click(`.ck-kb [data-k="${k}"]`); await p.clock.runFor(100); }, pinIn = async (p, x) => { for (const k of x) await p.click(`.ck-nums [data-k="${k}"]`); await p.click('.ck-nums [data-k=ok]'); await p.clock.runFor(200); };
const text = p => p.locator('#app').innerText();
test('My Day: the card says when you are on, clocks in and out, and asks when it is late', async () => {
  const p = await open('15:10'), card = p.locator('#shiftCard'); let t = await card.innerText(); assert.match(t, /You're on today/); assert.match(t, /Starts in 20 min/); assert.match(t, /On with you\s+Tess Teacher/); assert.match(t, /Fri 12 Mar/); assert.ok(!/Thu 11 Mar/.test(t), 'a draft is not shown'); assert.ok(!t.includes('$'));
  await shot(p, 'card-before'); await card.locator('[data-act=clock-in]').click(); await p.clock.runFor(200); assert.match(await card.innerText(), /Clocked in at 3:10pm/); assert.equal((await D(p)).time_entries[0].shift_id, 's1');
  await p.clock.setSystemTime(new Date('2027-03-10T17:00:00+11:00')); await p.clock.runFor(61000); assert.match(await card.innerText(), /You're on now[\s\S]*2h 2\dm left|You're on now[\s\S]*2h 30m left/); await shot(p, 'card-on');
  await p.clock.setSystemTime(new Date('2027-03-10T20:10:00+11:00')); await p.clock.runFor(61000); await card.locator('[data-act=clock-out]').click(); await p.clock.runFor(200); assert.match(await p.locator('#modal').innerText(), /finished at 7:30pm/); await shot(p, 'card-late');
  await p.click('#modal [data-why=extended]'); await p.clock.runFor(300); assert.equal((await D(p)).time_entries[0].flag, 'over'); assert.match(await text(p), /1\s*clock-in to check/);
  await p.evaluate(() => { location.hash = '#/roster'; }); await p.click('[data-act=r-tab][data-v=hours]'); assert.match(await text(p), /Finished late/); await shot(p, 'hours'); await p.click('[data-act=te-ok]'); await p.clock.runFor(200); assert.equal((await D(p)).time_entries[0].flag, null); assert.deepEqual(p.errs, []); await p.context().close(); });
test('My Day on a phone, for a teacher, and with clocking switched off', async () => {
  let p = await open('16:00', { role: 'teacher', size: { width: 390, height: 844 } }); assert.match(await p.locator('#shiftCard').innerText(), /Not clocked in yet/); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot(p, 'card-phone'); await p.context().close();
  p = await open('16:00', { role: 'teacher', access: { 'roster.clock': { teacher: 'none' } } }); assert.equal(await p.locator('#shiftCard [data-act^=clock]').count(), 0); assert.match(await p.locator('#shiftCard').innerText(), /You're on now/); await p.context().close(); });
test('the tablet: a child types their name and checks in', async () => {
  const p = await open('15:25', { hash: '#/kiosk' }); await shot(p, 'kiosk-idle'); const kid = await p.evaluate(() => { const S = window.HUB.S, c = S.classes.filter(c => c.active && c.day === 2 && c.end_time > '15:30'), e = S.enrolments.find(e => c.some(x => x.id === e.class_id) && !e.end_date && S._students[e.student_id].status === 'active'), s = S._students[e.student_id]; return { id: s.id, first: s.first.toLowerCase(), c: e.class_id }; });
  await type(p, kid.first); await shot(p, 'kiosk-people'); await p.click(`[data-act=ck-pick][data-id="${kid.id}"]`); await p.click(`[data-act=ck-in][data-c="${kid.c}"]`); await p.clock.runFor(300); assert.match(await text(p), /Thank you/); await shot(p, 'kiosk-thanks');
  assert.ok((await D(p)).attendance.some(a => a.student_id === kid.id && a.class_id === kid.c && a.date === '2027-03-10' && a.status === 'present')); await p.clock.runFor(16000); assert.equal(await p.inputValue('#kname'), '', 'ready for the next person'); assert.deepEqual(p.errs, []); await p.context().close(); });
test('the tablet: tapping a class still works, and searching keeps your place', async () => { const p = await open('15:25', { hash: '#/kiosk' }); await p.click('.ck-tiles a >> nth=0'); await p.waitForSelector('#kq'); await p.click('#kq'); await p.keyboard.type('zzz'); assert.equal(await p.inputValue('#kq'), 'zzz'); assert.match(await text(p), /No names match/); await p.fill('#kq', ''); await p.click('[data-act=checkin] >> nth=0'); await p.clock.runFor(300); assert.match(await text(p), /Checked in/); await p.context().close(); });
test('the tablet: staff clock in with a PIN, cover someone, and a manager adds an extra shift', async () => {
  const p = await open('15:25', { hash: '#/kiosk' }); await type(p, 'tess'); assert.match(await text(p), /Your shift: 3:30pm to 8:00pm/); await p.click('[data-act=ck-clock]'); await shot(p, 'kiosk-pin'); await pinIn(p, '0000'); assert.match(await text(p), /isn't right/); await pinIn(p, '2580'); assert.match(await text(p), /Clocked in at 3:25pm/); await shot(p, 'kiosk-in'); await p.click('[data-act=ck-home]');
  await type(p, 'max'); await p.click('[data-act=ck-clock]'); await shot(p, 'kiosk-noshift'); await p.click('[data-v=cover]'); await p.click('[data-v=s1]'); await pinIn(p, '2580'); assert.equal((await D(p)).shifts.find(x => x.id === 's1').staff_id, 'max'); await p.click('[data-act=ck-home]');
  await type(p, 'olive'); await p.click('[data-act=ck-clock]'); await p.click('[data-v=extra]'); await p.click('.ck-chips [data-v=max]'); await pinIn(p, '2580'); await p.selectOption('#ckUntil', { label: '6:00pm' }); await shot(p, 'kiosk-times'); await p.click('[data-act=ck-send]'); await p.clock.runFor(300);
  const d = await D(p); assert.equal(d.shifts.find(x => x.staff_id === 'me' && x.note === 'Extra shift').end_time, '18:00:00'); assert.equal(d.time_entries.length, 3); assert.deepEqual(p.errs, []); await p.context().close(); });
test('the tablet: the staff menu needs its PIN, then lists who is on', async () => { const p = await open('15:25', { hash: '#/kiosk', pin: '7412' }); await p.click('[data-act=ck-staff]'); await pinIn(p, '1111'); assert.match(await text(p), /isn't right/); assert.equal(await p.locator('[data-act=kiosk-exit]').count(), 0); await pinIn(p, '7412'); assert.match(await text(p), /Clock staff in or out[\s\S]*Tess Teacher/); await shot(p, 'kiosk-staff'); await p.click('[data-act=kiosk-exit]'); await p.waitForSelector('#shiftCard'); await p.context().close(); });
