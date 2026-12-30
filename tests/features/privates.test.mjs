// Private lessons: booking, who sees what and money in the database, and the screens. Run: npm run test:features
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-0000000000' + n, WHO = { owner: 'a1', manager: 'a2', desk: 'a3', teacher: 'a4', stranger: 'a5' }, STAFF = { owner: U('b1'), manager: U('b2'), desk: U('b3'), teacher: U('b4') };
const run = (who, sql, setup = '') => { const r = spawnSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env, input: `begin; ${setup} set local role ${who === 'anon' ? 'anon' : 'authenticated'}; set local request.jwt.claims = '${JSON.stringify(who === 'anon' ? { role: 'anon' } : { role: 'authenticated', sub: U(WHO[who]) })}'; ${sql}; rollback;` }); return { ok: r.status === 0, out: String(r.stdout).trim(), err: String(r.stderr).trim() }; };
const yes = (...a) => { const r = run(...a); assert.ok(r.ok, r.err); return r.out; }, no = (...a) => assert.equal(run(...a).ok, false, a[1] + ' was allowed');

let web, b; before(async () => { execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'ignore' }); web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
// two weeks away, and never a Sunday: there are no classes then
const DAY = `(now() at time zone 'Australia/Sydney')::date + 14 + (extract(isodow from now() at time zone 'Australia/Sydney') = 7)::int`, KIDS = [U('c1'), U('c2')], day = `create temp table t as select ${DAY} d; grant select on t to public;`;
const ready = `${day} update private_types set price = 7777; insert into private_times (staff_id, date, start_time, end_time) values ('${STAFF.teacher}', ${DAY}, '12:00', '14:00');`;
const book = (at = '12:00', o = {}) => `select private_book('${o.who || STAFF.teacher}', (select id from private_types where mins = ${o.mins || 45}), ${o.day || '(select d from t)'}, '${at}', '${o.kid || KIDS[0]}', 'Splits')`;
const taken = ready + `insert into private_bookings (id, staff_id, student_id, type_name, date, start_time, end_time, price) values ('${U('91')}', '${STAFF.teacher}', '${KIDS[0]}', '45 minutes', ${DAY}, '12:00', '12:45', 7777), ('${U('92')}', '${STAFF.desk}', '${KIDS[1]}', '45 minutes', ${DAY}, '12:00', '12:45', 7777);`;
test('the office books a free time, and the teacher gets a to-do', () => {
  for (const w of ['owner', 'manager', 'desk']) assert.match(yes(w, `${book()}; reset role; select start_time || ' ' || end_time || ' ' || price || ' ' || status || ' ' || paid || ' ' || booked_by from private_bookings`, ready), new RegExp(`12:00:00 12:45:00 7777.00 booked false ${STAFF[w]}`));
  assert.match(yes('desk', `${book()}; reset role; select title from tasks where assigned_to = '${STAFF.teacher}'`, ready), /New private lesson: Ava Alpha, .* at 12:00pm/);
  for (const w of ['teacher', 'stranger', 'anon']) no(w, book(), ready); no('desk', `insert into private_bookings (staff_id, student_id, type_name, date, start_time, end_time) values ('${STAFF.teacher}', '${KIDS[0]}', 'x', current_date + 9, '12:00', '12:45')`, ready);
});
test('a time that isn\'t free is refused', () => {
  const why = (re, at, o, setup = ready) => { const r = run('desk', book(at, o), setup); assert.equal(r.ok, false, String(re)); assert.match(r.err, re); };
  why(/isn't free/, '13:30'); why(/isn't free/, '11:45'); why(/isn't free/, '12:30', {}, taken); why(/isn't free/, '12:00', { who: STAFF.desk }); why(/from the list/, '12:05'); why(/from the list/, '23:30');
  yes('desk', book('12:45'), taken); yes('desk', book('12:00'), taken + `update private_bookings set status = 'cancelled';`); yes('desk', `${book()}; ${book('12:45', { kid: KIDS[1] })}`, ready); no('desk', `${book()}; ${book('12:15', { kid: KIDS[1] })}`, ready);
  why(/24 hours/, '12:00', { day: `(now() at time zone 'Australia/Sydney')::date` }, ready + `update private_times set date = (now() at time zone 'Australia/Sydney')::date;`);
  why(/closed/, '12:00', {}, ready + `insert into settings select 'closures', jsonb_build_array(jsonb_build_object('name', 'Break', 'from', d, 'to', d)) from t on conflict (key) do update set value = excluded.value;`);
  why(/isn't free/, '12:00', {}, ready + `insert into classes (name, day, start_time, end_time, teacher_id) select 'Acro', extract(isodow from d) - 1, '12:30', '13:30', '${STAFF.teacher}' from t;`);
  // once that week's classes are rostered, the roster says who is teaching, not the usual teacher
  const cls = `insert into classes (id, name, day, start_time, end_time, teacher_id) select '${U('97')}', 'Acro', extract(isodow from d) - 1, '12:30', '13:30', null from t;`, on = (who, st = 'published') => cls + `insert into shifts (staff_id, date, start_time, end_time, class_ids, status) select '${who}', d, '12:00', '14:00', '{${U('97')}}', '${st}' from t;`;
  why(/isn't free/, '12:00', {}, ready + on(STAFF.teacher)); yes('desk', book(), ready + on(STAFF.teacher, 'draft')); yes('desk', book(), ready + on(STAFF.desk) + `update classes set teacher_id = '${STAFF.teacher}';`);
  why(/length again/, '12:00', {}, ready + 'update private_types set active = false;'); why(/staff list/, '12:00', {}, ready + `update staff set active = false, on_roster = false where id = '${STAFF.teacher}';`);
  yes('desk', book(), ready + `update staff set active = false where id = '${STAFF.teacher}';`); // can't sign in, still teaches
});
test('teachers only see and mark their own; cancelling and paid are the office\'s', () => {
  const n = 'select count(*) from private_bookings'; assert.equal(yes('teacher', n, taken), '1'); assert.equal(yes('desk', n, taken), '2'); assert.equal(yes('stranger', n, taken), '0'); no('anon', n, taken);
  const set = (x, w = 'teacher', id = '91') => [w, `update private_bookings set ${x} where id = '${U(id)}'; select count(*) from private_bookings where ${x.replaceAll(',', ' and ')}`, taken];
  assert.equal(yes(...set(`status = 'done'`)), '1'); assert.equal(yes(...set(`status = 'done'`, 'teacher', '92')), '0'); no(...set('paid = true')); no(...set(`status = 'cancelled'`)); no(...set(`notes = 'x'`)); no(...set(`start_time = '13:00'`, 'desk'));
  assert.equal(yes(...set('paid = true', 'desk')), '1'); no('desk', `update private_bookings set status = 'cancelled'; update private_bookings set status = 'booked'`, taken); assert.equal(yes('owner', `delete from private_bookings; ${n}`, taken), '2');
  assert.match(yes('manager', `update private_bookings set status = 'cancelled' where id = '${U('91')}'; reset role; select title from tasks where assigned_to = '${STAFF.teacher}'`, taken), /Private lesson cancelled: Ava Alpha/);
});
test('teachers add and remove only their own free times', () => {
  const add = s => `insert into private_times (staff_id, date, start_time, end_time) values ('${s}', current_date + 3, '10:00', '11:00')`; yes('teacher', add(STAFF.teacher)); yes('desk', add(STAFF.teacher)); no('teacher', add(STAFF.desk)); no('stranger', add(STAFF.teacher)); no('anon', add(STAFF.teacher));
  assert.equal(yes('teacher', `delete from private_times; reset role; select count(*) from private_times`, ready + add(STAFF.desk) + ';'), '1');
});
test('prices: whoever books lessons sees and sets them, teachers with only their own do not', () => {
  const more = 'select hub_more(current_date)', add = `insert into private_types (name, mins, price) values ('x', 90, 5)`; for (const w of ['owner', 'manager', 'desk']) assert.ok(yes(w, more, taken).includes('7777'), w); for (const w of ['teacher', 'stranger']) assert.ok(!yes(w, more, taken).includes('7777'), w);
  for (const w of ['desk', 'teacher']) { no(w, 'select price from private_types', taken); no(w, 'select price from private_bookings', taken); no(w, add); } yes('manager', add); yes('manager', 'update private_types set price = 60', taken);
});
test('opening the hub: each person gets only what they may see, and signed out gets nothing', () => {
  const counts = `select jsonb_array_length(m -> 'private_times'), jsonb_array_length(m -> 'private_bookings'), jsonb_array_length(m -> 'private_types') from (select hub_more(current_date) m) q`;
  assert.equal(yes('desk', counts, taken), '1|2|3'); assert.equal(yes('teacher', counts, taken), '1|1|3'); assert.equal(yes('stranger', counts, taken), '0|0|0'); no('anon', counts, taken);
});
test('reporting a problem is no reason to read families', () => {
  const keys = yes('owner', 'reset role; select string_agg(k, \' \') from jsonb_object_keys(perm_defaults()) k').split(' '), only = k => `insert into settings values ('access', '${JSON.stringify(Object.fromEntries(keys.map(x => [x, { teacher: x === k ? 'write' : 'none' }])))}') on conflict (key) do update set value = excluded.value;`, n = 'select count(*) from families';
  for (const k of ['problems.report', 'problems.handle', 'settings.certs', 'privates.types', 'privates.mine']) assert.equal(yes('teacher', n, only(k)), '0', k); assert.notEqual(yes('teacher', n, only('privates.book')), '0');
});
test('deleting a family\'s data removes unpaid lessons and keeps paid ones by name only', () => {
  const erase = paid => yes('owner', `select family_erase('${U('95')}'); reset role; select count(*), count(notes) from private_bookings where student_id = '${KIDS[0]}'; select count(*) from families where id = '${U('f1')}' and mobile is null`,
    taken + `update private_bookings set paid = ${paid}, notes = 'Splits'; delete from sign_requests; delete from holds; insert into privacy_requests (id, family_id, name, steps) values ('${U('95')}', '${U('f1')}', 'Ann Alpha', '{"identity":"x","billing":"x"}');`).split('\n').slice(-2);
  assert.deepEqual(erase(false), ['0|0', '0']); assert.deepEqual(erase(true), ['1|0', '1']);
});
const open = async (role, hash, size = { width: 1280, height: 900 }) => { const p = await (await b.newContext({ viewport: size })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); await as(p, role); await p.goto(web.url + '/?demo=1' + hash); await p.reload(); await p.waitForSelector('nav'); return p; };
const as = (p, role) => p.evaluate(role => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff[0].role = role; localStorage.setItem(k, JSON.stringify(D)); }, role);
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true }), fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the screen');
const data = (p, fn) => p.evaluate(fn => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); const out = new Function('D', fn)(D); localStorage.setItem(k, JSON.stringify(D)); return out; }, fn);
const far = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clean = `D.private_times = []; D.private_bookings = []; D.shifts = []; D.classes.forEach(c => c.teacher_id = null); D.settings = D.settings.filter(x => x.key !== 'closures');`;
test('on a phone: a teacher adds free times, the office books one, then marks it done and paid', async () => {
  const p = await open('teacher', '#/privates', { width: 390, height: 844 }); await data(p, clean); await p.reload(); await p.waitForSelector('nav'); p.on('dialog', d => d.accept());
  assert.equal(await p.locator('.tabs button').count(), 2); await p.click('[data-act=pv-tab][data-v=times]'); await p.click('[data-act=pv-time-new]'); assert.equal(await p.locator('[data-form=pv-time] [name=staff_id]').count(), 0);
  await p.fill('[name=date]', far(4)); await p.fill('[name=from]', '10:00'); await p.fill('[name=to]', '11:30'); await p.fill('[name=until]', far(19)); await p.click('[data-form=pv-time] .pri'); await p.waitForSelector('#main .item'); assert.equal(await p.locator('#main .item').count(), 3); assert.doesNotMatch(await p.locator('#main').innerText(), /\$/); await fits(p); await shot(p, 'pv-times');
  await as(p, 'desk'); await p.reload(); await p.waitForSelector('nav'); await p.click('[data-act=pv-tab][data-v=book]'); await p.locator('[data-act=pv-type]', { hasText: '45' }).click(); assert.deepEqual(await p.locator('.pv-day').first().locator('[data-act=pv-slot]').allInnerTexts(), ['10:00am', '10:15am', '10:30am', '10:45am']);
  assert.match(await p.locator('#main').innerText(), /45 minutes · \$55/); await fits(p); await shot(p, 'pv-book'); await p.locator('[data-act=pv-slot]').first().click(); await p.fill('#pvQ', 'zzzz'); await p.click('[data-form=pv-book] .pri'); assert.equal(await p.locator('#modal').count(), 1);
  const kid = await data(p, `const s = D.students.find(x => x.status === 'active'); return s.first + ' ' + s.last;`); await p.fill('#pvQ', kid); await p.click('[data-act=pv-pick]'); await fits(p); await shot(p, 'pv-form'); await p.click('[data-form=pv-book] .pri'); await p.waitForSelector(`#main .item:has-text("${kid}")`); await fits(p); await shot(p, 'pv-list');
  assert.match(await p.locator('#main').innerText(), /\$55/); assert.doesNotMatch(await p.locator('#main').innerText(), /this month's lessons/); await p.click('[data-act=pv-tab][data-v=book]'); assert.deepEqual(await p.locator('.pv-day').first().locator('[data-act=pv-slot]').allInnerTexts(), ['10:45am'], 'the booked time is gone');
  await data(p, `D.private_bookings[0].date = '${far(-1)}';`); await p.goto(web.url + '/?demo=1#/today'); await p.reload(); await p.click('.need-row:has-text("private lesson")'); await p.click('[data-act=pv-mark][data-v=done]'); await p.waitForSelector('#main .chip:text("Done")'); await p.click('[data-act=pv-paid]'); await p.waitForSelector('text=No lessons coming up');
  assert.deepEqual(await data(p, `return [D.private_bookings[0].status, D.private_bookings[0].paid]`), ['done', true]); assert.deepEqual(p.errs, []); await p.context().close();
});
test('classes, closures and short notice are left out of the times', async () => {
  const p = await open('owner', '#/privates'); await data(p, clean + `const me = D.staff[0].id, w = (new Date('${far(6)}T12:00').getDay() + 6) % 7; for (const d of ['${far(0)}', '${far(6)}', '${far(8)}']) D.private_times.push({ id: d, staff_id: me, date: d, start_time: '09:00:00', end_time: '11:00:00' }); Object.assign(D.classes[0], { active: true, teacher_id: me, day: w, start_time: '09:30:00', end_time: '10:00:00' }); D.settings.push({ key: 'closures', value: [{ name: 'Break', from: '${far(8)}', to: '${far(8)}' }] });`);
  await p.reload(); await p.waitForSelector('.pv-day'); await p.locator('[data-act=pv-type]', { hasText: '30' }).click(); assert.deepEqual(await p.locator('[data-act=pv-slot]').allInnerTexts(), ['9:00am', '10:00am', '10:15am', '10:30am']); assert.match(await p.locator('#main').innerText(), /30 minutes · \$40/); await shot(p, 'pv-owner'); assert.deepEqual(p.errs, []); await p.context().close();
});
test('a teacher rostered on a class can\'t be booked over it', async () => {
  const p = await open('owner', '#/privates'); await data(p, clean + `const me = D.staff[0].id, d = '${far(new Date().getDay() === 1 ? 5 : 6)}'; D.private_times.push({ id: 'a', staff_id: me, date: d, start_time: '09:00:00', end_time: '11:00:00' }); Object.assign(D.classes[0], { active: true, day: (new Date(d + 'T12:00').getDay() + 6) % 7, start_time: '09:30:00', end_time: '10:30:00' }); D.shifts.push({ id: 's', staff_id: me, date: d, start_time: '09:00:00', end_time: '12:00:00', status: 'published', class_ids: [D.classes[0].id] });`);
  await p.reload(); await p.waitForSelector('.pv-day'); await p.locator('[data-act=pv-type]', { hasText: '30' }).click(); assert.deepEqual(await p.locator('[data-act=pv-slot]').allInnerTexts(), ['9:00am', '10:30am']); assert.deepEqual(p.errs, []); await p.context().close();
});
test('the sample lessons, the teacher\'s My Day card, and prices for the owner', async () => {
  const p = await open('teacher', '#/today'); await data(p, `D.private_bookings.forEach(x => x.staff_id = D.staff[0].id);`); await p.reload(); await p.waitForSelector('h2:has-text("Your private lessons")'); await shot(p, 'pv-myday');
  await as(p, 'owner'); await p.goto(web.url + '/?demo=1#/privates'); await p.reload(); await p.click('[data-act=pv-tab][data-v=list]'); assert.match(await p.locator('#main').innerText(), /\$55/); await shot(p, 'pv-owner-list'); await p.click('[data-act=pv-tab][data-v=types]'); await p.locator('[data-act=pv-type-edit]').last().click(); await p.fill('[name=price]', '88'); await p.click('[data-form=pv-type] .pri'); await p.waitForSelector('text=$88'); await shot(p, 'pv-types'); assert.deepEqual(p.errs, []); await p.context().close();
});
