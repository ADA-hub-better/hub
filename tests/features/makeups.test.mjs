// Make-ups run out on 31 December of the year the class was missed, as the joining terms say: on the roll (demo hub) and in the parent app's database function.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' }, q = s => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', s], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
let b, web; before(async () => { execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'ignore' }); web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });

test("a parent who can't make it gets a make-up until the end of that class's year", () => {
  const [token, kid] = q("select f.portal_token || ' ' || s.id from families f join students s on s.family_id = f.id where length(f.portal_token) >= 32 and s.status <> 'past' limit 1").split(' ');
  q(`insert into enrolments (student_id, class_id, start_date) select '${kid}', c.id, syd_today() - 30 from classes c where c.active limit 1`);
  const all = JSON.parse(q(`set role anon; select portal_sessions('${token}', 63)`)).filter(x => x.kind === 'regular' && x.student_id === kid && !x.locked), x = all[all.length - 1]; assert.ok(x);
  q(`set role anon; select portal_away('${token}', '${kid}', '${x.class_id}', '${x.date}', '')`);
  assert.equal(q(`select expires_on || ' ' || status from makeups where student_id = '${kid}' and missed_date = '${x.date}'`), x.date.slice(0, 4) + '-12-31 owed'); });

test('the setting for a number of weeks is gone', () => assert.equal(q("select value ? 'makeup_weeks' from settings where key = 'studio'"), 'f'));

test('marking someone away gives a make-up until 31 December, and a closure never moves it', async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 900 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(web.url + '/?demo=1'); await p.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('ascendance-hub-demo')));
  const made = () => p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))); return D.makeups.map(m => [m.id, m.missed_date, m.expires_on]); });
  const c = await p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))), e = D.enrolments.find(e => !e.end_date && D.students.find(s => s.id === e.student_id).status === 'active'), c = D.classes.find(x => x.id === e.class_id), d = new Date(); while ((d.getDay() + 6) % 7 !== c.day) d.setDate(d.getDate() - 1); return { id: c.id, kid: e.student_id, d: d.toLocaleDateString('en-CA') }; });
  const had = (await made()).map(m => m[0]); await p.goto(`${web.url}/?demo=1#/class/${c.id}/${c.d}`); const away = p.locator('#main button', { hasText: /^Away$/ }).first(); await away.waitFor();
  assert.match(await p.locator('#main').innerText(), /make-up to use by 31 December/); await away.click();
  await p.waitForFunction(n => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))).makeups.length > n, had.length);
  const m = (await made()).find(x => !had.includes(x[0])); assert.equal(m[2], m[1].slice(0, 4) + '-12-31');
  await p.goto(web.url + '/?demo=1#/settings'); await p.locator('[data-act=cl-new]').click(); assert.equal(await p.locator('[name=mk]').count(), 0); assert.equal(await p.locator('[name=makeup_weeks]').count(), 0);
  await p.fill('[data-form=cl-new] [name=from]', c.d); await p.fill('[data-form=cl-new] [name=to]', c.d.slice(0, 4) + '-12-31'); await p.click('[data-form=cl-new] .btn.pri'); await p.locator('text=Summer break').first().waitFor();
  assert.equal((await made()).find(x => x[0] === m[0])[2], m[2]); assert.deepEqual(errs, []); await p.context().close(); });

// ---------- the Sunday check ----------
const F = '00000000-0000-0000-0000-0000000000f1', id = n => `00000000-0000-0000-0000-00000000${n}`;
// a fixed Sunday evening in term, so the day the tests run never matters
const check = (sun = '2027-03-14', clock = '18:17') => JSON.parse(q(`begin; create or replace function public.syd_today() returns date language sql stable as $f$ select '${sun}'::date $f$;
  do $f$ declare d text := pg_get_functiondef('public.makeups_check()'::regprocedure); begin execute regexp_replace(d, 'clock time := [^;]*;', 'clock time := ''${clock}'';'); end $f$; select makeups_check(); commit`));
const kid = (n, more = "'active'") => q(`insert into students (id, family_id, first, last, status) values ('${id(n)}', '${F}', 'K${n}', 'Test', ${more})`);
const cl = (n, day, name) => q(`insert into classes (id, name, day, start_time, end_time, age_group) select '${id(n)}', '${name}', ${day}, '16:00', '17:00', id from age_groups limit 1`);
const enrol = (s, c, from = '2027-01-01', to = null) => q(`insert into enrolments (student_id, class_id, start_date, end_date) values ('${id(s)}', '${id(c)}', '${from}', ${to ? `'${to}'` : 'null'})`);
const came = (s, c, d, st = 'present', src = 'efc') => q(`insert into attendance (student_id, class_id, date, status, source) values ('${id(s)}', '${id(c)}', '${d}', '${st}', '${src}')`);
const credits = s => q(`select coalesce(string_agg(missed_date || ' ' || status || ' ' || expires_on || ' ' || source, ', ' order by missed_date), '') from makeups where student_id = '${id(s)}'`);

test('the Sunday check gives a make-up to children who missed class, once, and to nobody else', () => {
  q("update settings set value = '[{\"from\":\"2027-03-05\",\"to\":\"2027-03-05\",\"name\":\"Shut\"}]' where key = 'closures'; insert into settings (key, value) select 'closures', '[{\"from\":\"2027-03-05\",\"to\":\"2027-03-05\",\"name\":\"Shut\"}]' where not exists (select 1 from settings where key = 'closures'); delete from enrolments");
  cl('ca01', 0, 'Mon'); cl('ca02', 1, 'NoRoll'); cl('ca03', 4, 'Fri'); cl('ca04', 6, 'Sun');
  for (const n of ['5001', '5002', '5003', '5004', '5005', '5006', '5007', '5008']) kid(n); // came, missed, on hold, left, class with no roll, started later, told us, closed day
  for (const n of ['5001', '5002', '5003', '5007']) enrol(n, 'ca01'); enrol('5004', 'ca01', '2027-01-01', '2027-02-20'); enrol('5005', 'ca02'); enrol('5006', 'ca01', '2027-03-15'); enrol('5008', 'ca03'); enrol('5001', 'ca04'); enrol('5002', 'ca04');
  q(`insert into holds (family_id, student_ids, reason, start_date, end_date, status) values ('${F}', '{${id('5003')}}', 'travel', '2027-03-01', '2027-03-20', 'active')`);
  came('5001', 'ca01', '2027-03-08'); came('5001', 'ca01', '2027-03-01'); came('5002', 'ca01', '2027-03-01'); came('5007', 'ca01', '2027-03-01'); came('5001', 'ca03', '2027-03-05', 'makeup'); came('5001', 'ca03', '2027-03-12', 'makeup'); came('5008', 'ca03', '2027-03-12'); came('5001', 'ca04', '2027-03-14'); came('5001', 'ca04', '2027-03-07'); came('5002', 'ca04', '2027-03-07');
  came('5007', 'ca01', '2027-03-08', 'absent', 'parent'); q(`insert into makeups (student_id, missed_class_id, missed_date, expires_on) values ('${id('5007')}', '${id('ca01')}', '2027-03-08', '2027-12-31')`);
  assert.equal(check('2027-03-14', '16:30').given, 1); assert.equal(credits('5002'), '2027-03-08 owed 2027-12-31 sunday'); // Sunday's class isn't over yet
  assert.equal(check().given, 1); assert.equal(credits('5002'), '2027-03-08 owed 2027-12-31 sunday, 2027-03-14 owed 2027-12-31 sunday');
  assert.equal(check().given, 0); assert.equal(credits('5007'), '2027-03-08 owed 2027-12-31 hub');
  for (const n of ['5001', '5003', '5004', '5005', '5006', '5008']) assert.equal(credits(n), '', n);
  assert.equal(q("select count(*) || ' ' || min(title) from tasks where title like 'Make-ups: nobody%'"), '1 Make-ups: nobody was marked in for NoRoll Tue 9 Mar 4:00pm. Mark the roll and the next Sunday check gives any make-ups.');
  assert.equal(JSON.parse(q(`set role anon; select portal_get(repeat('a',64))`)).kids.find(s => s.first === 'K5002').makeups.length, 2); });

test('a late check-in takes the make-up back, and coming to another class uses one', () => {
  came('5002', 'ca01', '2027-03-08'); const r = check(); assert.equal(r.taken_back, 1); assert.equal(credits('5002'), '2027-03-14 owed 2027-12-31 sunday');
  came('5002', 'ca03', '2027-03-12', 'makeup'); assert.equal(check().used, 1); assert.equal(credits('5002'), '2027-03-14 used 2027-12-31 sunday'); // swapped earlier in the same week
  assert.equal(check().used, 0);
  q(`update makeups set status = 'booked', booked_class_id = '${id('ca02')}', booked_date = '2027-03-09' where student_id = '${id('5007')}'`); came('5007', 'ca02', '2027-03-09', 'makeup'); assert.equal(check().used, 1); assert.match(credits('5007'), /used/); });

test('a make-up that would already have run out is not given', () => {
  came('5001', 'ca01', '2027-12-27'); check('2028-01-02'); assert.equal(credits('5002').includes('2027-12-27'), false); });

test('only the timer can run the Sunday check', () => {
  assert.equal(q("select has_function_privilege('anon', 'makeups_check()', 'execute') or has_function_privilege('authenticated', 'makeups_check()', 'execute')"), 'f');
  assert.equal(q("select schedule from cron.job where jobname = 'hub-sunday-makeups'"), '17 8 * * 0'); });

test('the text about Sunday make-ups starts off and unapproved', () => {
  assert.equal(q("select mode || ' ' || (approved_at is null) || ' ' || marketing from automations where key = 'makeup_sunday'"), 'off true false'); });

test('while off it writes nothing; switched to record it writes one text per family', async () => {
  const p = await (await b.newContext()).newPage(), errs = [], K = "Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo'))"; p.on('pageerror', e => errs.push(e.message));
  await p.goto(web.url + '/?demo=1'); await p.waitForFunction(`!!${K} && JSON.parse(localStorage.getItem(${K})).automations.some(a => a.key === 'makeup_sunday')`); await p.waitForTimeout(800);
  const put = mode => p.evaluate(`(() => { const D = JSON.parse(localStorage.getItem(${K})), f = D.families.find(f => D.students.filter(s => s.family_id === f.id && s.status === 'active').length > 1), ks = D.students.filter(s => s.family_id === f.id && s.status === 'active').slice(0, 2), day = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
    D.automations.find(a => a.key === 'makeup_sunday').mode = '${mode}'; D.makeups = D.makeups.filter(m => m.source !== 'sunday');
    [ks[0], ks[0], ks[1]].forEach((s, i) => D.makeups.push({ id: 'sun' + i, student_id: s.id, missed_class_id: D.classes[i].id, missed_date: day, expires_on: day.slice(0, 4) + '-12-31', status: 'owed', source: 'sunday', created_at: new Date().toISOString() }));
    localStorage.setItem(${K}, JSON.stringify(D)); return [f.parent_first, ...ks.map(s => s.first)]; })()`);
  const texts = async () => { await p.reload(); await p.locator('#main h1').first().waitFor(); await p.waitForTimeout(1500); return p.evaluate(`JSON.parse(localStorage.getItem(${K})).outbox.filter(o => o.automation === 'makeup_sunday').map(o => o.status + ': ' + o.body)`); };
  await put('off'); assert.deepEqual(await texts(), []);
  const [parent, one, two] = await put('record'); await texts(); const got = await texts(); assert.equal(got.length, 1);
  assert.match(got[0], new RegExp(`^recorded: Hi ${parent}, we've added a free make-up for (${one} and ${two}|${two} and ${one}) after a missed class\\..*parent app: http`)); assert.deepEqual(errs, []); await p.context().close(); });
