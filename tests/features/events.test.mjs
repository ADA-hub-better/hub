// The event planner: planning, booking and running an event, who may do what, and no prices for people who can't see them.
// Run: node --test tests/features/events.test.mjs   (the database part uses the throwaway Postgres from tests/security/db.sh)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-000000000' + n, EV = U('0e2'), D1 = U('101'), D2 = U('102'), AVA = U('0c1'), BEN = U('0c2'), WHO = { owner: U('0a1'), manager: U('0a2'), desk: U('0a3'), teacher: U('0a4') };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: c === 0, out: out.trim(), err: err.trim() })); p.stdin.end(sql); });
const as = who => who === 'anon' ? `set local role anon; set local request.jwt.claims = '{"role":"anon"}';` : `set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[who], email: who + '@example.com' })}';`;
const run = (who, sql, setup = '', look = '') => psql(`begin; ${setup}; ${as(who)} ${sql}; ${look ? 'reset role; ' + look + ';' : ''} rollback;`);
const ok = async (...a) => { const r = await run(...a); assert.ok(r.ok, r.err); return r.out; }, no = async (re, ...a) => { const r = await run(...a); assert.equal(r.ok, false, 'it was allowed'); assert.match(r.err, re); };
const access = o => `insert into settings values ('access','${JSON.stringify(o)}') on conflict (key) do update set value = excluded.value;`;
const DESK = access({ 'events.list': { desk: 'write' }, 'events.build': { desk: 'write' }, 'events.students': { desk: 'write' } }), OFF = access({ 'events.list': { teacher: 'read' }, 'events.students': { teacher: 'read' }, 'events.build': { teacher: 'none' }, 'events.approve': { desk: 'none', teacher: 'none' } });
const E1 = U('901'), IN = (paid = true, status = 'paid') => `insert into event_entries (id, event_id, group_id, student_id, costume_status, paid) values ('${E1}','${EV}','${D1}','${AVA}','none',${paid}); insert into event_bookings (ref, event_id, group_id, student_id, family_id, status, amount, parent_first, mobile, email, child_first, held_until) values ('AAAAAAAAAA','${EV}','${D1}','${AVA}','${U('0f1')}','${status}',80,'Ann','0411000001','ann@example.com','Ava', now())`;
let web, b;
before(async () => { if (!process.env.KEEP_DB) execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'inherit' }); web = await serve(); b = await chromium.launch(); });
after(async () => { await b?.close(); web?.close(); });

// ---- the database
test('the server writes who signed a child in and when, and nobody is signed out before they are in', async () => {
  const at = await ok('desk', `update event_entries set in_at = '2001-01-01', in_by = '${U('0b1')}' where id = '${E1}'`, DESK + IN(), `select in_at > now() - interval '1 minute', in_by from event_entries where id = '${E1}'`); assert.equal(at, 't|' + U('0b3'));
  await no(/Sign them in first/, 'desk', `update event_entries set out_at = now(), out_to = 'Ann' where id = '${E1}'`, DESK + IN());
  assert.equal(await ok('desk', `update event_entries set in_at = now() where id = '${E1}'; update event_entries set out_at = now(), out_to = 'Ann' where id = '${E1}'`, DESK + IN(), `select out_to, out_by from event_entries where id = '${E1}'`), 'Ann|' + U('0b3'));
});
test('taking a paid child off frees the place, cancels the booking and leaves a job to check the refund', async () => {
  assert.equal(await ok('desk', `select event_take_off('${E1}')->>'refund'`, DESK + IN(), `select (select count(*) from event_entries where id = '${E1}'), (select status from event_bookings where ref = 'AAAAAAAAAA'), (select count(*) from tasks where title like 'Refund or credit to check: Ava%'), event_left('${D1}')`), 'true\n0|cancelled|1|2');
  assert.match(await ok('desk', `select event_take_off('${E1}')->>'refund'`, DESK + IN(false, 'pay_at_studio')), /false/);
});
test('moving a child moves their booking too, and never into a full day', async () => {
  assert.equal(await ok('desk', `select event_move('${E1}','${D2}')`, DESK + IN(), `select (select group_id from event_entries where id = '${E1}'), (select group_id from event_bookings where ref = 'AAAAAAAAAA')`), `${D2}|${D2}`);
  await no(/full/, 'desk', `select event_move('${E1}','${D2}')`, DESK + IN() + `; update event_groups set capacity = 1 where id = '${D2}'; insert into event_entries (event_id, group_id, student_id) values ('${EV}','${D2}','${BEN}')`);
  await no(/different price/, 'desk', `select event_move('${E1}','${D2}')`, DESK + IN() + `; update event_groups set fee = 20 where id = '${D2}'`);
});
test('people without the permission can do none of it', async () => {
  await no(/permissions/, 'teacher', `select event_take_off('${E1}')`, OFF + IN()); await no(/permissions/, 'teacher', `select event_move('${E1}','${D2}')`, OFF + IN()); await no(/permission denied/, 'anon', `select event_take_off('${E1}')`, IN());
  await no(/permission denied/, 'anon', 'select count(*) from event_todos'); await no(/permission denied/, 'desk', `select event_left('${D1}')`, DESK);
  await no(/row-level security/, 'teacher', `insert into event_todos (event_id, title) values ('${EV}','x')`, OFF);
  await no(/public calendar/, 'desk', `insert into events (name, kind, show_public) values ('x','other',true)`, DESK + OFF.replace('events.list', 'zz')); });
test('a booked day can\'t be deleted, and an event with no price set can\'t open', async () => {
  await no(/Families have booked/, 'owner', `delete from event_groups where id = '${D1}'`, IN()); await no(/Families have booked/, 'owner', `delete from events where id = '${EV}'`, IN());
  await no(/Set the price/, 'owner', `update events set pack = 'live' where id = '${EV}'`, `update events set pack = 'review', details = '{"price_unset":true}' where id = '${EV}'`); });
test('someone who is paying right now can\'t be removed', () => no(/payment page/, 'desk', `select event_take_off(null, (select id from event_bookings where ref = 'AAAAAAAAAA'))`, DESK + IN(false, 'pending') + `; update event_bookings set held_until = now() + interval '20 minutes'`));
const book = o => `select event_book('${JSON.stringify({ slug: 'test-camp', parent_first: 'Cat', parent_last: 'New', mobile: '0422000001', email: 'cat@example.com', consent: true, ...o })}'::jsonb)`;
test('each child is booked on their own days, and an old page without them still books every day', async () => {
  const look = `select string_agg(child_first || ':' || g.name, ',' order by child_first, g.name), sum(amount) from event_bookings b join event_groups g on g.id = b.group_id`;
  assert.ok((await ok('anon', book({ sessions: [D1, D2], kids: [{ first: 'Kit', last: 'New', age: '7', sessions: [D1, D2] }, { first: 'Leo', last: 'New', age: '5', sessions: [D2] }] }), '', look)).endsWith('Kit:Day 1,Kit:Day 2,Leo:Day 2|240.00'));
  assert.ok((await ok('anon', book({ sessions: [D1, D2], kids: [{ first: 'Kit', last: 'New', age: '7' }] }), '', look)).endsWith('Kit:Day 1,Kit:Day 2|160.00'));
});

// ---- the screens
const errs = new Map(), page = async (path, o = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 900 }, ...o }), p = await c.newPage(), e = []; errs.set(p, e); p.on('pageerror', x => e.push(x.message)); p.on('dialog', d => d.accept()); await p.goto(web.url + path); return p; };
const done = async p => { assert.deepEqual(errs.get(p), []); await p.context().close(); }, db = p => p.evaluate(() => JSON.parse(localStorage[Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo'))]));
const open = async (p, name) => { await p.click(`.ev-row:has-text("${name}")`); await p.waitForSelector('.ev-hd'); };
test('plan a camp, change it, and open its bookings', async () => {
  const p = await page('/?demo=1#/events'); await p.click('[data-act=evb-open]'); await p.click('.evb-pick[data-v=camp]'); await p.click('#evbSave'); assert.match(await p.innerText('#evbForm'), /Give it a name/); assert.match(await p.innerText('#evbForm'), /Pick at least one day/);
  await p.fill('[name=name]', 'Spring Camp'); await p.click('#evbNextM'); await p.click('#evbNextM'); await p.click('.evb-cal .wk >> nth=1'); assert.match(await p.innerText('.evb-say'), /^5 days/); await p.click('.evb-cal .d.on >> nth=0'); assert.match(await p.innerText('.evb-say'), /^4 days/); assert.match(await p.innerText('#evbPv'), /Spring Camp/);
  await p.click('.evb-themes summary'); await p.locator('[data-evb-t]').first().fill('Circus day'); await p.click('#evbSave'); await p.waitForSelector('.ev-hd');
  let D = await db(p), e = D.events.find(x => x.name === 'Spring Camp'), gs = D.event_groups.filter(g => g.event_id === e.id); assert.equal(e.pack, 'draft'); assert.equal(gs.length, 4); assert.equal(gs[0].name, 'Circus day'); assert.equal(gs[0].fee, 80); const wf = D.workflows.find(w => w.event_id === e.id); assert.equal(D.automations.filter(a => a.workflow === wf.id && a.mode === 'record').length, 5); assert.ok(D.event_todos.some(t => t.event_id === e.id));
  await p.click('[data-act=ev-edit]'); await p.fill('[name=start]', '10:00'); await p.click('.evb-cal .d.on >> nth=3'); await p.click('#evbSave'); await p.waitForSelector('.ev-hd');
  D = await db(p); gs = D.event_groups.filter(g => g.event_id === e.id); assert.deepEqual([gs.length, gs[0].start_time, gs[0].name], [3, '10:00', 'Circus day']); assert.ok(D.automations.some(a => a.workflow === wf.id && a.body.includes('10')), 'its texts follow the new time');
  await p.click('[data-act=evp-approve]'); await p.waitForSelector('text=Bookings open'); await p.click('.tabs [data-v=promo]'); for (const t of ['texts', 'email', 'flyer', 'posts', 'photos', 'tv', 'page']) await p.click(`[data-act=evp-part][data-v=${t}]`); await done(p);
});
test('on the day: sign in, sign out, move and take off', async () => {
  const p = await page('/?demo=1#/events'); await open(p, 'Summer Holiday Camp'); const name = await p.locator('.ev-kid:has([data-act=ev-in]) .who b').first().innerText(), row = p.locator('.ev-kid', { hasText: name }).first();
  await row.locator('[data-act=ev-in]').click(); await row.locator('[data-act=ev-out]').click(); await p.fill('[name=out_to]', 'Nan'); await p.click('.modal .btn.pri'); await p.locator('.ev-kid.gone', { hasText: 'with Nan' }).waitFor();
  const n = async () => Number(await p.innerText('.ev-count b')), before = await n(); await p.locator('.ev-kid .who').first().click(); await p.click('.modal [data-act=ev-entry-del]'); await p.waitForFunction(x => Number(document.querySelector('.ev-count b').textContent) === x, before - 1);
  const later = await db(p), day = later.event_groups.filter(g => g.name === 'Show day')[0], kid = p.locator('.ev-kid .who').first(); await kid.click(); if (await p.locator('.modal [name=to] option').count() > 1) { await p.locator('.modal [name=to]').selectOption({ index: 1 }); await p.click('.modal [data-form=ev-move] .btn'); await p.waitForFunction(x => Number(document.querySelector('.ev-count b').textContent) === x, before - 2); } else await p.keyboard.press('Escape'); assert.ok(day);
  await p.click('.tabs [data-v=fams]'); await p.locator('[data-act=ev-paid]').first().click(); await p.click('.tabs [data-v=todo]'); await p.locator('.ev-todo input:not(:checked)').first().click(); await p.fill('[data-form=evt] [name=title]', 'Book the photographer'); await p.click('[data-form=evt] .btn'); await p.waitForSelector('text=Book the photographer'); await done(p);
});
test('a concert keeps its time, and the next one can be copied from it', async () => {
  const p = await page('/?demo=1#/build'); await p.click('.evb-pick[data-v=concert]'); await p.fill('[name=name]', 'Winter Showcase'); await p.click('#evbNextM'); await p.click('.evb-cal .d >> nth=10'); await p.fill('[name=start]', '18:30'); await p.fill('[name=end]', '20:00'); await p.click('#evbSave'); await p.waitForSelector('.ev-hd'); assert.match(await p.innerText('.ev-hd'), /6:30pm to 8/);
  assert.match(await p.innerText('.tabs'), /Routines/); await p.click('[data-act=ev-again]'); assert.equal(await p.inputValue('[name=start]'), '18:30'); assert.match(await p.innerText('.evb-say'), /No days/); await done(p);
});
test('an empty calendar day opens a new event on that day', async () => { const p = await page('/?demo=1#/build/2027-03-20'); await p.click('.evb-pick[data-v=party]'); assert.match(await p.innerText('.evb-say'), /20 Mar/); await done(p); });
test('the booking page: two children on different days, kept after a reload, and booked', async () => {
  const p = await page('/e/?demo=1&s=test-camp', { viewport: { width: 360, height: 740 } }); await p.waitForSelector('#f'); const boxes = await p.locator('[name=sid]:enabled').count();
  for (let i = 0; i < boxes; i++) await p.locator('[name=sid]:enabled').nth(i).check(); await p.click('#addKid'); await p.locator('[data-k=first]').nth(0).fill('Mia'); await p.locator('[data-k=first]').nth(1).fill('Leo');
  if (boxes > 1) { await p.locator('.which').nth(1).locator('button').first().click(); assert.equal(await p.innerText('#tot'), '$' + 80 * (boxes * 2 - 1)); }
  assert.equal(await p.locator('[data-k=skip]:visible').count(), 0); const tot = await p.innerText('#tot'); await p.reload(); await p.waitForSelector('#f'); await p.waitForTimeout(300); assert.equal(await p.innerText('#tot'), tot); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const i of [0, 1]) await p.locator('.photoq').nth(i).locator('label').first().click(); await p.fill('[name=parent_first]', 'Jo'); await p.fill('[name=mobile]', '0400000009'); await p.fill('[name=email]', 'jo@example.com'); await p.check('[name=consent]'); await p.click('#go'); await p.waitForSelector('.end'); assert.ok((await p.innerText('.end')).includes('Please pay ' + tot)); await done(p);
});
test('nothing is wider than a phone', async () => {
  const p = await page('/?demo=1#/events', { viewport: { width: 360, height: 740 } }), fits = async w => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w); await p.waitForSelector('.ev-row'); await fits('list'); await open(p, 'Summer Holiday Camp');
  for (const t of ['days', 'fams', 'promo', 'todo']) { await p.click(`.tabs [data-v=${t}]`); await fits(t); } await p.goto(web.url + '/?demo=1#/build'); await p.click('.evb-pick[data-v=camp]'); await fits('build'); await done(p);
});
test('without the price permission there are no amounts on any event screen, and the event waits for a price', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8'), body = src.replace(/const seePrices = \(\) => .*/, 'const seePrices = () => false, seePaid = () => false, seeBiz = () => false;'); assert.notEqual(body, src);
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.route(/\/a\/app\.[^/]*js/, r => r.fulfill({ contentType: 'text/javascript', body: body.replace(/\/a\/demo\.js/g, '/a/demo.js') })); const p = await c.newPage(), e = []; errs.set(p, e); p.on('pageerror', x => e.push(x.message));
  await p.goto(web.url + '/?demo=1#/events'); await p.waitForSelector('.ev-row'); const clean = async w => assert.doesNotMatch(await p.innerText('#main'), /\$\s?\d/, w); await clean('list');
  for (const n of ['Summer Holiday Camp', 'End of Year Concert', 'Acro exams']) { await p.goto(web.url + '/?demo=1#/events'); await open(p, n); for (const t of await p.locator('.tabs button').all()) if (await t.getAttribute('data-v') !== 'promo') { await t.click(); await clean(n + ' ' + await t.innerText()); } }
  await p.goto(web.url + '/?demo=1#/build'); await p.click('.evb-pick[data-v=camp]'); assert.equal(await p.locator('[name=fee]').count(), 0); await p.fill('[name=name]', 'No Price Camp'); await p.click('#evbNextM'); await p.click('.evb-cal .d >> nth=10'); await clean('builder'); await p.click('#evbSave'); await p.waitForSelector('.ev-note'); assert.match(await p.innerText('.ev-note'), /no price yet/); assert.ok(await p.locator('[data-act=evp-approve]').isDisabled()); await done(p);
});
test('with prices but not business money, one child\'s fee shows and the event totals don\'t', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8'), body = src.replace("seeBiz = () => may('money.business:read')", 'seeBiz = () => false'); assert.notEqual(body, src);
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.route(/\/a\/app\.[^/]*js/, r => r.fulfill({ contentType: 'text/javascript', body: body.replace(/\/a\/demo\.js/g, '/a/demo.js') })); const p = await c.newPage(), e = []; errs.set(p, e); p.on('pageerror', x => e.push(x.message));
  await p.goto(web.url + '/?demo=1#/events'); await p.waitForSelector('.ev-row'); await open(p, 'End of Year Concert'); const t = await p.innerText('#main'); assert.match(t, /\$\d/); assert.match(t, /\d+ not paid/i); assert.doesNotMatch(t, /still to pay|\$[\d,.]+ paid/i); await done(p);
});
