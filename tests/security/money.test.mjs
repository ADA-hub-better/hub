// Money: nobody sees any unless an owner switches it on for them, on the screens and in the database. Made-up people on a throwaway local Postgres.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-0000000000' + n, WHO = { owner: U('a1'), manager: U('a2'), desk: U('a3'), teacher: U('a4'), stranger: U('a5') };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: c === 0, out: out.trim(), err: err.trim() })); p.stdin.end(sql); });
const as = who => who === 'anon' ? `set local role anon; set local request.jwt.claims = '{"role":"anon"}';` : `set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[who] })}';`;
// both family switches off, unless a test sets its own access
const OFF = `insert into settings values ('access','{"money.prices":{"admin":"none","desk":"none"},"money.paid":{"admin":"none","desk":"none"}}') on conflict (key) do update set value = excluded.value || settings.value;`;
const run = (who, sql, setup = '') => psql(`begin; ${MONEY} ${setup === 'defaults' ? '' : setup + OFF} ${as(who)} ${sql}; rollback;`);
// made-up ids and times can hold 7777 by chance (22:16:56.777746), so they are taken out before the search
const plain = t => t.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'ID').replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?/g, 'TIME').replace(/\b[0-9a-f]{32,}\b/g, 'KEY');
const allowed = async (who, sql, setup) => { const r = await run(who, sql, setup); assert.ok(r.ok, 'should work: ' + r.err); return plain(r.out); };
const refused = async (who, sql, why, setup) => { const r = await run(who, sql, setup); assert.equal(r.ok, false, why + ' (it was allowed)'); return r.err; };
const access = o => `insert into settings values ('access','${JSON.stringify(o)}') on conflict (key) do update set value = excluded.value;`;
// every amount is 7777-ish, so one search finds any that gets out
const MONEY = `update plans set weekly_price = 7777; insert into products (id, name, price) values ('${U('71')}', 'Leotard', 7777); update event_groups set fee = 7777; insert into efc_members (id, student, overdue, next_amount) values ('m1', 'Ava Alpha', 7777, 7777), ('m2', 'Ben Beta', 0, 7777);
  insert into event_bookings (ref, event_id, group_id, parent_first, parent_last, mobile, email, child_first, child_last, amount, status) select 'EV1', event_id, id, 'A', 'B', '0400', 'a@example.com', 'C', 'D', 7777, 'paid' from event_groups limit 1;
  insert into pass_requests (parent_first, parent_last, mobile, child_first, child_last, amount, pay_status) values ('A', 'B', '0400', 'C', 'D', 7777, 'studio'); insert into parties (id, contact_name, total, deposit) values ('${U('72')}', 'Pat', 7777, 7777);
  update private_types set price = 7777; insert into private_bookings (staff_id, student_id, type_name, date, start_time, end_time, price) values ('${U('b4')}', '${U('c1')}', 'x', current_date, '09:00', '10:00', 7777);
  insert into print_requests (title, est_cost, cost, status) values ('Flyer', 7777, 7777, 'requested'); insert into settings values ('pass', '{"price":777.7,"was":7777}'), ('fees', '{"joining_fee":7777}') on conflict (key) do update set value = excluded.value;
  insert into tasks (title) values ('Card payment to check: refund or match booking X ($7777 paid)'); insert into audit (action, detail) values ('event_paid', '{"amount":7777}');`;
const TABLES = ['plans', 'products', 'event_groups', 'efc_members', 'event_bookings', 'pass_requests', 'parties', 'print_requests', 'private_types', 'private_bookings'];
const load = 'select hub_load(current_date)', all = o => access(Object.fromEntries(KEYS.map(k => [k, { admin: 'write', desk: 'write', teacher: 'write', ...o[k] }])));
const APP = readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8'), KEYS = new Function(APP.slice(APP.indexOf('const PERMS = ['), APP.indexOf('// PERMS end')) + ';return PERMS')().flatMap(([a, , xs]) => xs.map(x => a + '.' + x[0]));
const NONE = access(Object.fromEntries(KEYS.map(k => [k, { admin: 'none', desk: 'none', teacher: 'none' }])));
const { chromium } = createRequire(import.meta.url)('playwright'); let b, web;
before(async () => { if (!process.env.KEEP_DB) execFileSync(fileURLToPath(new URL('./db.sh', import.meta.url)), { env, stdio: 'inherit' }); web = await serve(); b = await chromium.launch(); });
after(async () => { await b?.close(); web?.close(); });

test('the search for money skips ids and times, and nothing else', () => {
  for (const x of ['"at":"2026-12-30T22:16:56.777746+00:00"', '"id":"a7777b00-1111-4222-8333-444444447777"', '"token":"' + 'a7777b'.repeat(8) + '"']) assert.ok(!plain(x).includes('7777'), x); for (const x of ['"fee":7777', '"fee":7777.00', '"t":"$7777 paid"', '"id":"x7777"']) assert.ok(plain(x).includes('7777'), x); });
test('out of the box managers and front desk see prices and what families owe, teachers see neither, and business money is for owners', async () => {
  assert.ok((await allowed('owner', load, 'defaults')).split('7777').length > 15); for (const w of ['teacher', 'stranger']) assert.ok(!(await allowed(w, load, 'defaults')).includes('7777'), w);
  const q = `select (select count(*) from see_plans where weekly_price = 7777) > 0, (select count(*) from see_efc_members where overdue = 7777), (select count(cost) + count(est_cost) from see_print_requests), can_do('money.business')`;
  for (const w of ['manager', 'desk']) assert.equal(await allowed(w, q, 'defaults'), 't|1|0|f', w); assert.equal(await allowed('owner', q, 'defaults'), 't|1|2|t'); });
test('with the family switches off nobody but an owner gets any money when the hub opens', async () => { for (const w of ['manager', 'desk', 'teacher', 'stranger']) assert.ok(!(await allowed(w, load)).includes('7777'), w); });
test('everything on but business money: no print cost comes out', async () => { for (const w of ['manager', 'desk']) assert.equal(await allowed(w, 'select count(cost) + count(est_cost) from see_print_requests', all({ 'money.business': { admin: 'none', desk: 'none', teacher: 'none' } })), '0', w); });
test('every other permission together still shows no money', async () => { const s = all({ 'money.prices': { admin: 'none', desk: 'none', teacher: 'none' }, 'money.paid': { admin: 'none', desk: 'none', teacher: 'none' }, 'money.business': { admin: 'none', desk: 'none', teacher: 'none' } });
  for (const w of ['manager', 'desk', 'teacher']) { assert.ok(!(await allowed(w, load, s)).includes('7777'), w); for (const t of ['tasks', 'audit', 'settings', ...TABLES.filter(t => !t.startsWith('private_')).map(t => 'see_' + t)] /* lesson prices go with booking lessons: features/privates */) assert.ok(!(await allowed(w, `select json_agg(x) from ${t} x`, s)).includes('7777'), w + ' ' + t); } });
test('the money columns cannot be read from the tables, by anyone signed in, in any way', async () => {
  const cols = (await psql('select t || \'.\' || col from masked.money_cols()')).out.split('\n'); assert.ok(cols.length >= 12);
  for (const c of cols) { const [t, k] = c.split('.'); for (const w of ['teacher', 'manager', 'anon']) for (const q of [`select ${k} from ${t}`, `select * from ${t}`, `select count(*) from ${t} where ${k} is not null`, `select 1 from ${t} order by ${k}`]) assert.match(await refused(w, q, c), /permission denied/);
    if (k !== 'owes') assert.match(await refused('manager', `update ${t} set ${k} = 1 returning ${k}`, c), /permission denied/); }
  assert.match(await refused('anon', 'select * from see_plans', 'anon'), /permission denied/); });
test('see prices and see what is paid are separate, and each works for one person', async () => {
  const me = (k, w) => `insert into settings select 'access', jsonb_build_object('${k}', jsonb_build_object(id::text, 'read')) from staff where user_id = '${WHO[w]}' on conflict (key) do update set value = excluded.value;`, sum = `select (select count(*) from see_plans where weekly_price = 7777) > 0, (select count(*) from see_efc_members where overdue = 7777), (select count(*) from settings where key in ('pass', 'fees'))`;
  assert.equal(await allowed('desk', sum, me('money.prices', 'desk')), 't|0|2'); assert.equal(await allowed('desk', sum, me('money.paid', 'desk')), 'f|1|0'); assert.equal(await allowed('teacher', sum, me('money.prices', 'desk')), 'f|0|0', 'nobody else gets it'); });
test('an amount never comes with rows the person may not see', async () => { const s = access({ 'money.paid': { teacher: 'read' } }); assert.equal(await allowed('teacher', 'select count(*) from see_parties', s), '0'); assert.equal(await allowed('stranger', 'select count(*) from masked.money(\'plans\')'), '0'); });
test('the overdue list says who, never how much; and only to people with that list', async () => {
  assert.equal(await allowed('desk', `select string_agg(id || owes::text || coalesce(overdue::text, '-'), ' ' order by id) from see_efc_members`), 'm1true- m2false-'); assert.equal(await allowed('teacher', 'select count(owes) from see_efc_members'), '0'); });
test('people who can\'t see money can\'t change it, and saving the rest leaves it alone', async () => {
  const s = access({ 'events.list': { teacher: 'write' } }); await allowed('teacher', `update event_groups set name = 'New name'`, s); await refused('teacher', 'update event_groups set fee = 0', 'fee', s); await allowed('desk', `update parties set guests = 9`); await refused('desk', 'update parties set total = 1', 'party');
  await allowed('teacher', `insert into event_groups (event_id, name, fee) values ('${U('e2')}', 'Day 9', 0)`); await refused('teacher', `insert into event_groups (event_id, name, fee) values ('${U('e2')}', 'Day 9', 5)`, 'new fee');
  assert.equal((await psql(`begin; ${MONEY} ${as('desk')} update parties set guests = 9; reset role; select distinct total from parties; rollback;`)).out, '7777.00');
  await allowed('desk', 'update parties set total = 1', access({ 'money.paid': { desk: 'read' } })); });
test('what needs a price is off until See prices is on, whatever its own switch says', async () => {
  const ask = `select string_agg(k, ' ' order by k) from unnest(array['memberships.changes','passes.joining','recommend.plans','settings.plans','shop.products','events.build']) k where can_do(k, 'write')`, js = new Function(APP.match(/const NEEDS_PRICES = .*;/)[0] + ';return NEEDS_PRICES')();
  assert.deepEqual(js, (await psql(`select array_to_string(perm_needs_prices(), ' ')`)).out.split(' ')); for (const w of ['manager', 'desk']) assert.equal(await allowed(w, ask), '');
  assert.equal(await allowed('manager', ask, access({ 'money.prices': { admin: 'read' } })), [...js].sort().join(' ')); });
test('a tab opened before this can\'t put the joining fee back where everyone reads it', async () => assert.equal(await allowed('owner', `update settings set value = value || '{"joining_fee":7777}' where key = 'studio'; select value ? 'joining_fee' from settings where key = 'studio'`), 'f'));
test('every column of those tables can be read, or is on the money list', async () => {
  const missing = (await psql(`select c.table_name || '.' || c.column_name from information_schema.columns c where c.table_schema = 'public' and c.table_name = any('{${TABLES}}') and not exists (select 1 from masked.money_cols() m where m.t = c.table_name and m.col = c.column_name)
    and (not has_column_privilege('authenticated', 'public.' || c.table_name, c.column_name, 'select') or not exists (select 1 from information_schema.columns v where v.table_schema = 'public' and v.table_name = 'see_' || c.table_name and v.column_name = c.column_name))`)).out;
  assert.equal(missing, '', 'end the migration that added it with: select private.money_views();');
  const odd = (await psql(`select table_name || '.' || column_name from information_schema.columns c where table_schema = 'public' and table_name not like 'see\\_%' and data_type in ('numeric', 'money') and column_name ~ 'price|amount|fee|cost|weekly|total|deposit|overdue|wage|rate|pay' and not exists (select 1 from masked.money_cols() m where m.t = c.table_name and m.col = c.column_name) order by 1`)).out;
  assert.equal(odd, 'joins.weekly', 'a new money column: add it to masked.money_cols(), or keep its rows behind a money permission (as joins is)'); });
test('with everything switched off a login reads no families, children or money', async () => {
  for (const w of ['manager', 'desk', 'teacher']) for (const t of ['families', 'students', 'memberships', 'enrolments', 'attendance', 'makeups', 'trials', 'holds', 'event_entries', 'student_skills', 'notes', 'tasks', 'see_efc_members', 'text_suppress', 'mail_suppress']) assert.equal(await allowed(w, `select count(*) from ${t}`, NONE), '0', `${w} ${t}`);
  assert.equal(await allowed('teacher', 'select count(*) from families'), '2', 'teachers still get names for their rolls'); assert.equal(await allowed('teacher', 'select count(*) from families', NONE + access({ ...Object.fromEntries(KEYS.map(k => [k, { teacher: 'none' }])), 'timetable.roll': { teacher: 'write' } })), '2');
  const seen = async k => allowed('teacher', 'select (select count(*) from families) || \' \' || (select count(*) from students)', access({ ...Object.fromEntries(KEYS.map(k => [k, { teacher: 'none' }])), [k]: { teacher: 'read' } })); assert.equal(await seen('timetable.view'), '0 2'); assert.equal(await seen('learn.lessons'), '0 0'); });
test('someone with only Recommendations can send one to a new family; the activity log is for owners', async () => {
  const s = access({ ...Object.fromEntries(KEYS.map(k => [k, { desk: 'none' }])), 'recommend.plans': { desk: 'write' }, 'money.prices': { desk: 'read' } });
  await allowed('desk', `insert into families (id, parent_first, parent_last) values ('${U('91')}', 'New', 'Parent'); insert into students (id, family_id, first, last) values ('${U('92')}', '${U('91')}', 'Kid', 'Parent'); update families set mobile = '0400 111 222' where id = '${U('91')}'; update students set dob = '2018-01-01' where id = '${U('92')}'`, s);
  await refused('desk', `update students set medical = 'x' where id = '${U('c1')}'`, 'medical', s); assert.equal(await allowed('manager', 'select count(*) from audit'), '0'); });
test('phone alerts ask the same question for each person, and staff can\'t ask it about others', async () => {
  const q = (w, k) => `select staff_may(id, '${k}') from staff where user_id = '${WHO[w]}'`; assert.equal((await psql(q('desk', 'inbox.chats'))).out, 't'); assert.equal((await psql(q('teacher', 'inbox.chats'))).out, 'f'); await refused('manager', q('desk', 'inbox.chats'), 'asking about someone else'); });

// ---- the screens, on the demo hub (its data has every amount, so anything shown is the screen's own mistake)
const open = async (role, access) => { const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav');
  await p.evaluate(({ role, access }) => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff.find(x => x.role === 'owner').role = role; D.settings = D.settings.filter(x => x.key !== 'access').concat({ key: 'access', value: access }); localStorage.setItem(k, JSON.stringify(D)); }, { role, access }); await p.reload(); await p.waitForSelector('nav'); return p; };
const SCREENS = ['today', 'approvals', 'care', 'families', 'timetable', 'trial', 'passes', 'memberships', 'recommend', 'events', 'dashboard', 'roster', 'parties', 'shop', 'prints', 'settings'], $$ = /\$\s?\d/;
test('no screen shows a dollar amount to someone who may not see money, with everything else switched on', async () => {
  const on = Object.fromEntries(KEYS.map(k => [k, k.startsWith('money.') ? { admin: 'none', desk: 'none' } : { admin: 'write', desk: 'write' }]));
  await Promise.all(['admin', 'desk'].map(async role => { const p = await open(role, on), D = await p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))); return { f: D.families.map(x => x.id).slice(0, 12), e: (D.events || []).map(x => x.id) }; });
    const look = async (w, sel = '#app') => { const t = await p.locator(sel).first().innerText(); assert.ok(!$$.test(t), `${role} ${w}: ${(t.match(/.{0,60}\$\s?\d.{0,20}/) || [])[0]}`); assert.ok(!/undefined|NaN|Something went wrong/.test(t), role + ' ' + w); };
    for (const s of [...SCREENS, ...D.f.map(x => 'family/' + x), ...D.e.map(x => 'events/' + x)]) { await p.evaluate(h => { location.hash = '#/' + h; }, s); await p.waitForTimeout(80); await look(s);
      const n = await p.locator('.tabs button:visible').count(); for (let i = 0; i < n; i++) { const t = p.locator('.tabs button:visible').nth(i); if (!await t.count()) break; await t.click(); await p.waitForTimeout(50); await look(s + ' tab ' + i); } }
    for (const [h, act] of [['parties', 'party-new'], ['prints', 'pr-new'], ['family/' + D.f[0], 'join']]) { await p.evaluate(h => { location.hash = '#/' + h; }, h); await p.waitForTimeout(80); const x = p.locator(`[data-act=${act}]:visible`).first(); if (!await x.count()) continue; await x.click(); await p.waitForTimeout(80); await look(act, '#modal'); assert.equal(await p.locator('#modal :is([name=total],[name=deposit],[name=est_cost],[name=fee])').count(), 0, act); await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('#modal')?.remove()); }
    assert.deepEqual(p.errs, []); await p.context().close(); })); });
test('front desk as it comes sees prices, but no earnings, takings or totals', async () => { const p = await open('desk', { 'dashboard.numbers': { desk: 'read' }, 'prints.requests': { desk: 'write' } }); await p.evaluate(() => { location.hash = '#/shop'; }); await p.waitForTimeout(120); assert.match(await p.locator('#app').innerText(), $$); assert.ok(!/sold this month|stock on the shelf/.test(await p.locator('#app').innerText()));
  for (const s of ['dashboard', 'events', 'parties', 'prints']) { await p.evaluate(h => { location.hash = '#/' + h; }, s); await p.waitForTimeout(120); const t = await p.locator('.kpis').allInnerTexts(); assert.ok(!$$.test(t.join(' ')), s + ': ' + t.join(' ')); } assert.deepEqual(p.errs, []); await p.context().close(); });
test('with the switches on the amounts are there', async () => { const p = await open('admin', { 'money.business': { admin: 'read' } }); for (const s of ['dashboard', 'shop']) { await p.evaluate(h => { location.hash = '#/' + h; }, s); await p.waitForTimeout(120); assert.match(await p.locator('#app').innerText(), $$, s); } await p.context().close(); });
