// Ideas: a teacher asks to run an event or teach a new routine, and an owner answers. Who can do what in the database, then the screens on the demo hub.
// Run: node --test tests/features/ideas.test.mjs   (the database part uses the throwaway Postgres from tests/security/db.sh)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-000000000' + n, EV = U('0e2'), I1 = U('951'), I2 = U('952'), WHO = { owner: U('0a1'), manager: U('0a2'), desk: U('0a3'), teacher: U('0a4') };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: c === 0, out: out.trim(), err: err.trim() })); p.stdin.end(sql); });
const as = who => who === 'anon' ? `set local role anon; set local request.jwt.claims = '{"role":"anon"}';` : `reset role; set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[who], email: who + '@example.com' })}';`;
/** steps: [person, sql] one after another, rolled back at the end */
const run = (steps, setup = '') => psql(`begin; ${setup}; ${steps.map(([w, q]) => (w === 'db' ? 'reset role;' : as(w)) + ' ' + q + ';').join(' ')} rollback;`);
const ok = async (...a) => { const r = await run(...a); assert.ok(r.ok, r.err); return r.out; }, no = async (re, ...a) => { const r = await run(...a); assert.equal(r.ok, false, 'it was allowed'); assert.match(r.err, re); };
const access = o => `insert into settings values ('access','${JSON.stringify(o)}') on conflict (key) do update set value = excluded.value`;
const send = (o = {}, data = {}) => `select idea_send('${JSON.stringify({ id: I1, kind: 'event', title: 'Silks Workshop', about: 'Climbs and a foot lock', data: { type: 'workshop', from: '2027-03-06', start: '10:00', end: '12:00', cap: '12', ...data }, ...o })}'::jsonb)`;
const say = (w, t = '') => `select idea_decide('${I1}', '${w}', '${t}')`, R = ['teacher', send({ kind: 'routine' })], T = ['teacher', send()], st = ['db', `select status from ideas where id = '${I1}'`];
let web, b;
before(async () => { if (!process.env.KEEP_DB) execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'inherit' }); web = await serve(); b = await chromium.launch(); });
after(async () => { await b?.close(); web?.close(); });

// ---- the database
test('a teacher sends a routine, an owner says yes, and the teacher gets it as a to-do', async () => {
  const out = await ok([R, ['owner', say('yes', 'Go for it')], ['db', `select status, decided_by from ideas where id = '${I1}'; select title, assigned_to, created_by from tasks where title like 'Yes to%'`], ['teacher', `select status from ideas`]]);
  assert.match(out, new RegExp(`yes\\|${U('0b1')}`)); assert.match(out, new RegExp(`Yes to Silks Workshop\\. Go for it\\|${U('0b4')}\\|${U('0b1')}`)); assert.ok(out.endsWith('yes'));
});
test('a question goes back and forth, and sending the same one twice is still one', async () => {
  assert.ok((await ok([T, T, ['owner', say('question', 'Who spots?')], ['teacher', `select idea_answer('${I1}', 'Sam will')`], ['db', `select count(*), min(status), min(talk -> 0 ->> 'text'), min(talk -> 1 ->> 'text'), min(talk -> 1 ->> 'by') from ideas`]])).endsWith(`1|sent|Who spots?|Sam will|${U('0b4')}`));
  await no(/Write the question/, [T, ['owner', say('question')]]); await no(/Say why/, [T, ['owner', say('no', '  ')]]); await no(/no question/, [T, ['teacher', `select idea_answer('${I1}', 'x')`]]);
});
test('nobody can approve without the permission, answer twice, or write to the table', async () => {
  for (const w of ['teacher', 'desk', 'manager']) await no(/permissions/, [R, [w, say('yes')]]);
  await no(/permission denied/, [T, ['anon', say('yes')]]); await no(/permission denied/, [T, ['anon', 'select count(*) from ideas']]);
  await no(/answered already/, [R, ['owner', say('yes')], ['owner', say('no', 'changed my mind')]]); await no(/answered already/, [R, ['owner', say('yes')], ['teacher', send({ kind: 'routine', title: 'Something else' })]]); await no(/answered already/, [R, ['owner', say('yes')], ['teacher', `select idea_withdraw('${I1}')`]]);
  for (const w of ['teacher', 'owner']) { await no(/permission denied/, [T, [w, `update ideas set status = 'yes'`]]); await no(/permission denied/, [T, [w, 'delete from ideas']]); await no(/permission denied/, [[w, `insert into ideas (kind, title, about, asked_by) values ('event','x','x','${U('0b4')}')`]]); }
  assert.ok((await ok([R, ['desk', say('yes')], st], access({ 'ideas.approve': { desk: 'write' } }))).endsWith('yes'), 'given the permission, they can');
});
test('people see their own, and only approvers see everyone\'s', async () => {
  const n = ['select count(*) from ideas']; assert.ok((await ok([T, ['desk', n]])).endsWith('0')); assert.ok((await ok([T, ['manager', n]])).endsWith('0')); assert.ok((await ok([T, ['owner', n]])).endsWith('1')); assert.ok((await ok([T, ['teacher', n]])).endsWith('1'));
  await no(/isn't yours/, [T, ['desk', send({ title: 'Mine now' })]]); await no(/isn't yours/, [T, ['desk', `select idea_answer('${I1}', 'x')`]]); await no(/answered already/, [T, ['desk', `select idea_withdraw('${I1}')`]]);
});
test('with asking switched off they can\'t send, or see what they sent; and asking alone opens nothing about families', async () => {
  const off = access({ 'ideas.ask': { teacher: 'none' } }); await no(/permissions/, [T], off); assert.ok((await ok([['teacher', 'select count(*) from ideas']], off + `; insert into ideas (kind, title, about, asked_by) values ('event','x','x','${U('0b4')}')`)).endsWith('0'));
  const keys = JSON.parse((await psql('select perm_defaults()')).out), only = access(Object.fromEntries(Object.keys(keys).filter(k => k !== 'ideas.ask').map(k => [k, { teacher: 'none' }])));
  assert.equal(await ok([['teacher', 'select (select count(*) from families), (select count(*) from students), can_do(\'ideas.ask\', \'write\')']], only), '0|0|t');
});
test('what is sent is checked', async () => {
  for (const [re, o, d] of [[/a name/, { title: ' ' }], [/a little about/, { about: '' }], [/dates/, {}, { from: '2027-02-31' }], [/on or after/, {}, { to: '2027-03-01' }], [/finish after/, {}, { end: '09:00' }], [/times/, {}, { start: '99:00' }], [/how many/, {}, { cap: '-3' }], [/what kind/, {}, { type: 'heist' }], [/event or a routine/, { kind: 'x' }],
    [/class isn/, { kind: 'routine' }, { class: U('999') }], [/show isn/, { kind: 'routine' }, { show: EV }], [/https/, { kind: 'routine' }, { link: 'javascript:alert(1)' }]]) await no(re, [['teacher', send(o, d)]]);
  assert.equal((await ok([['teacher', send({ kind: 'routine' }, { link: 'https://example.com/v', song: 'City Lights', secret: 'x' })], ['db', `select data - 'from' from ideas`]])).split('\n').pop(), '{"link": "https://example.com/v", "song": "City Lights"}', 'only what the form asks is kept');
});
const NEW = U('9e1'), make = (kind = 'workshop', pack = 'none') => `insert into events (id, name, kind, pack, slug) values ('${NEW}', 'Silks Workshop', '${kind}', '${pack}', ${kind === 'exam' ? 'null' : `'silks'`})`, link = `select idea_link('${I1}', '${NEW}')`, pack = p => `update events set pack = '${p}' where id = '${NEW}'`, now = ['db', `select status || coalesce(event_id::text, '') from ideas`];
test('an event has to be built before it can be approved, and approving it answers the request', async () => {
  await no(/Build the event first/, [T, ['owner', say('yes')]]);
  const out = await ok([T, ['owner', make('workshop', 'draft')], ['owner', link], now, ['owner', pack('live')], now, ['db', `select title, assigned_to from tasks where title like 'Yes to%'`]]); assert.match(out, new RegExp(`sent${NEW}[\\s\\S]*yes${NEW}[\\s\\S]*Yes to Silks Workshop\\|${U('0b4')}`));
  await no(/being built/, [T, ['owner', make('workshop', 'draft')], ['owner', link], ['teacher', send({ title: 'Changed' })]]); await no(/already/, [T, ['owner', make('workshop', 'draft')], ['owner', link], ['teacher', `select idea_withdraw('${I1}')`]]); await no(/already/, [T, ['owner', make('workshop', 'draft')], ['owner', link], ['owner', link]]);
  await no(/permissions/, [T, ['owner', make()], ['desk', link]]); await no(/permissions/, [T, ['owner', make()], ['teacher', link]]);
  assert.match(await ok([T, ['owner', make('exam')], ['owner', link], now]), /yes/, 'built by someone who can approve, with no bookings: approved'); await no(/hasn't been approved/, [R, ['owner', make('exam')], ['owner', link]]);
});
test('an event built by someone who can\'t approve waits, whatever kind it is', async () => {
  const p = ['db', `select pack, made_by from events where id = '${NEW}'`], me = U('0b4');
  for (const k of ['exam', 'concert', 'workshop']) assert.ok((await ok([['teacher', make(k)], p])).endsWith(`draft|${me}`), k);
  await no(/can approve|Only an owner/, [['teacher', make('exam', 'draft')], ['teacher', pack('none')]]); await no(/Only an owner/, [['teacher', make('exam', 'draft')], ['teacher', pack('live')]]); await no(/can approve/, [['owner', make('exam')], ['teacher', pack('draft')]]);
  assert.ok((await ok([['owner', make('exam')], p])).endsWith(`none|${U('0b1')}`)); assert.ok((await ok([['teacher', make('exam')], ['teacher', `update events set made_by = null, back_note = 'x', name = 'New name' where id = '${NEW}'`], ['db', `select name, made_by, back_note is null from events where id = '${NEW}'`]])).endsWith(`New name|${me}|t`));
  const out = await ok([['teacher', make('exam')], ['teacher', pack('review')], ['owner', pack('none')], p, ['db', `select title, assigned_to, created_by from tasks where title like 'Approved%'`]]); assert.ok(out.endsWith(`none|${me}\nApproved: Silks Workshop|${me}|${U('0b1')}`), out);
  const off = access({ 'events.build': { teacher: 'none' }, 'events.list': { teacher: 'read' } }); await no(/row-level security|permission/i, [['teacher', make('exam')]], off);
});
test('it can be sent back with what to change, then sent again', async () => {
  const back = (t = 'Start at 10') => `select event_send_back('${NEW}', '${t}')`, B = [['teacher', make('exam')], ['teacher', pack('review')]], p = ['db', `select pack, back_note from events where id = '${NEW}'`];
  assert.match(await ok([...B, ['owner', back()], p, ['db', `select title, assigned_to from tasks where title like 'Change%'`], ['teacher', pack('review')], p]), new RegExp(`draft\\|Start at 10\\nChange Silks Workshop, then send it again: Start at 10\\|${U('0b4')}\\nreview\\|$`));
  for (const w of ['teacher', 'desk', 'manager']) await no(/permissions/, [...B, [w, back()]]); await no(/permission denied/, [...B, ['anon', back()]]); await no(/what to change/, [...B, ['owner', back(' ')]]); await no(/waiting for approval/, [['teacher', make('exam')], ['owner', back()]]);
});
test('only an owner picks who the alert goes to, and only someone who can approve', async () => {
  await no(/Only an owner/, [['manager', `select idea_to('${U('0b1')}')`]]); await no(/can't approve/, [['owner', `select idea_to('${U('0b4')}')`]]); assert.ok((await ok([['owner', `select idea_to('${U('0b1')}')`], ['db', `select value ->> 'to' from settings where key = 'ideas'`]])).endsWith(U('0b1')));
});
test('someone whose permissions were all switched off by hand doesn\'t get this one', async () => {
  const { readFileSync } = await import('node:fs'), sql = readFileSync(new URL('../../supabase/migrations/0076_ideas.sql', import.meta.url), 'utf8'), keys = Object.keys(JSON.parse((await psql('select perm_defaults()')).out)).filter(k => !k.startsWith('ideas.'));
  const out = await ok([['teacher', `select can_do('ideas.ask', 'write')`], ['desk', `select can_do('ideas.ask', 'write')`]], access(Object.fromEntries(keys.map(k => [k, { [U('0b4')]: 'none' }]))) + ';' + sql); assert.ok(out.endsWith('f\nt'), out);
});

// ---- the screens
const KEY = `Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo'))`, db = p => p.evaluate(`JSON.parse(localStorage[${KEY}])`);
const page = async (role, o = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 900 }, ...o }), p = await c.newPage(); p.errs = []; p.on('pageerror', x => p.errs.push(x.message)); p.on('dialog', d => d.accept()); await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav');
  if (role !== 'owner') { await p.evaluate(`(() => {  const k = ${KEY}, D = JSON.parse(localStorage[k]), me = D.staff[0]; D.staff.push({ ...me, id: 'boss', name: 'Robin Owner', email: 'r@example.com' }); me.role = '${role}'; D.ideas = []; D.settings.push({ key: 'ideas', value: { to: 'boss' } }); { const a = D.settings.find(x => x.key === 'access') || (D.settings.push({ key: 'access', value: {} }), D.settings.at(-1)); a.value['events.build'] = { teacher: '${o.build ? 'write' : 'none'}' }; if (${!!o.build}) a.value['money.prices'] = { teacher: 'read' }; } localStorage[k] = JSON.stringify(D); })()`); }
  await p.goto(web.url + '/?demo=1#/ideas'); await p.reload(); await p.waitForSelector('.ideas'); return p; };
const done = async p => { assert.deepEqual(p.errs, []); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.context().close(); };
test('a teacher who can\'t build events sends a short request from a phone, a routine too and changes one', async () => {
  const p = await page('teacher', { viewport: { width: 390, height: 844 } }); assert.match(await p.innerText('.ideas'), /Nothing sent yet/); await p.click('[data-act=idea-new][data-k=event]'); assert.match(await p.innerText('#modal form'), /Send to Robin/); assert.doesNotMatch(await p.innerText('#modal'), /price|\$/i);
  await p.fill('[name=title]', 'Tumble Night'); await p.selectOption('[name=type]', 'workshop'); await p.fill('[name=about]', 'Tumbling for beginners'); await p.fill('[name=from]', '2027-05-01'); await p.click('#modal form .btn.pri'); await p.waitForSelector('.idea'); assert.match(await p.innerText('.idea'), /Tumble Night[\s\S]*Waiting for an answer[\s\S]*Workshop/); assert.equal(await p.locator('[data-act=idea-say]').count(), 0);
  await p.click('[data-act=idea-new][data-k=routine]'); await p.fill('[name=title]', 'City Lights'); await p.selectOption('[name=class]', { index: 1 }); await p.fill('[name=about]', 'Upbeat jazz'); await p.click('#modal form .btn.pri'); await p.waitForFunction(() => document.querySelectorAll('.idea').length === 2);
  await p.click('.idea:has-text("City Lights") [data-act=idea-edit]'); await p.fill('[name=song]', 'Lights On'); await p.click('#modal form .btn.pri'); await p.waitForSelector('.idea:has-text("Lights On")'); assert.equal((await db(p)).ideas.length, 2); await done(p);
});
test('an owner sees it in Approvals, asks a question, builds it, and approving the built event says yes', async () => {
  const p = await page('owner'); await p.waitForSelector('.idea'); await p.goto(web.url + '/?demo=1#/approvals'); await p.click('.item:has-text("Event idea: Aerial Silks Workshop")'); await p.waitForSelector('.idea'); const c = '.idea:has-text("Aerial Silks") ';
  await p.click(c + '[data-v=question]'); await p.fill('#modal textarea', 'Who spots?'); await p.click('#modal form .btn.pri'); await p.waitForSelector(c + '.talk'); assert.match(await p.innerText(c), /Question to answer[\s\S]*You asked[\s\S]*Who spots\?/i);
  assert.equal(await p.locator(c + '[data-v=yes]').count(), 0, 'nothing to approve until it is built'); await p.click(c + '[data-act=idea-setup]'); await p.waitForSelector('#evbForm'); assert.equal(await p.inputValue('[name=name]'), 'Aerial Silks Workshop'); assert.equal(await p.inputValue('[name=cap]'), '12'); assert.equal(await p.locator('.evb-cal .d.on').count(), 1);
  await p.click('#evbSave'); await p.waitForSelector('.ev-hd'); const D = await db(p), e = D.events.find(x => x.name === 'Aerial Silks Workshop'); assert.equal(D.ideas.find(x => x.title === 'Aerial Silks Workshop').event_id, e.id); assert.equal(e.pack, 'draft', 'not open to families'); assert.notEqual(D.ideas.find(x => x.title === 'Aerial Silks Workshop').status, 'yes');
  await p.goto(web.url + '/?demo=1#/ideas'); assert.match(await p.innerText(c), /Being built/i); await p.click(c + 'a:has-text("Open Aerial")'); await p.click('[data-act=evp-approve]'); await p.waitForSelector('[data-act=copy-text]'); await p.goto(web.url + '/?demo=1#/ideas'); await p.waitForSelector('.ideas'); await p.waitForFunction(() => document.querySelector('.idea:not([hidden])')); assert.equal((await db(p)).ideas.find(x => x.title === 'Aerial Silks Workshop').status, 'yes'); await done(p);
});
test('an approved routine goes into its show once', async () => {
  const p = await page('owner'), c = '.idea:has-text("City Lights") '; await p.click(c + '[data-v=yes]'); await p.click('#modal form .btn.pri'); await p.click(c + '[data-act=idea-show]'); await p.waitForFunction(() => /Added to/.test(document.body.innerText)); const D = await db(p), g = D.event_groups.filter(x => x.name === 'City Lights'); assert.equal(g.length, 1); assert.ok(g[0].class_id); assert.equal(await p.locator('[data-act=idea-show]').count(), 0); await done(p);
});
test('a teacher who can build events builds it, sends it, gets it back, and sends it again', async () => {
  const p = await page('teacher', { build: true, viewport: { width: 390, height: 844 } }); assert.match(await p.innerText('#main'), /build it first, then send it to Robin/i); await p.click('a:has-text("Run an event")'); await p.click('.evb-pick[data-v=exam]'); await p.fill('[name=name]', 'Jazz exams'); await p.click('#evbNextM'); await p.click('.evb-cal .d >> nth=10'); await p.click('#evbSave'); await p.waitForSelector('.ev-hd');
  let e = (await db(p)).events.find(x => x.name === 'Jazz exams'); assert.equal(e.pack, 'draft'); assert.match(await p.innerText('.ev-note'), /Not sent yet/); assert.equal(await p.locator('[data-act=evp-approve]').count(), 0); await p.click('[data-act=evp-send]'); await p.waitForFunction(() => /Robin has this to look at/.test(document.querySelector('.ev-note').innerText));
  const D = await db(p), t = D.tasks.filter(x => /Jazz exams/.test(x.title)); assert.deepEqual(t.map(x => x.assigned_to), ['boss']); assert.equal(await p.locator('[data-act=evp-send],[data-act=evp-back]').count(), 0);
  await p.evaluate(`(() => { const k = ${KEY}, D = JSON.parse(localStorage[k]); Object.assign(D.events.find(x => x.name === 'Jazz exams'), { pack: 'draft', back_note: 'Start at 10' }); localStorage[k] = JSON.stringify(D); })()`); await p.goto(web.url + '/?demo=1#/ideas'); await p.reload(); await p.waitForSelector('.ideas'); assert.match(await p.innerText('.ideas'), /Jazz exams\s*Sent back: Start at 10/); await p.click('.ideas a:has-text("Jazz exams")'); assert.match(await p.innerText('.ev-note'), /What to change: Start at 10/); await p.click('[data-act=evp-send]'); await p.waitForFunction(() => /has this to look at/.test(document.querySelector('.ev-note').innerText)); await done(p);
});
test('an owner sends an event back with a note, or approves one that takes no bookings', async () => {
  const p = await page('owner'); await p.goto(web.url + '/?demo=1#/events'); await p.click('.ev-row:has-text("Circus Week")'); await p.click('[data-act=evp-back]'); await p.fill('#modal textarea', 'Add a lunch break'); await p.click('#modal .btn.pri'); await p.waitForFunction(() => /Add a lunch break/.test((document.querySelector('.ev-note') || {}).innerText)); assert.equal((await db(p)).events.find(x => x.name === 'Circus Week').pack, 'draft');
  await p.evaluate(`(() => { const k = ${KEY}, D = JSON.parse(localStorage[k]); Object.assign(D.events.find(x => x.name === 'Acro exams'), { pack: 'review', made_by: D.staff[1].id }); localStorage[k] = JSON.stringify(D); })()`); await p.goto(web.url + '/?demo=1#/approvals'); await p.reload(); await p.click('.item:has-text("Acro exams")'); await p.waitForSelector('.ev-hd'); assert.match(await p.innerText('.ev-note'), /built this/); await p.click('[data-act=evp-approve]'); await p.waitForFunction(() => !document.querySelector('[data-act=evp-approve]')); assert.equal((await db(p)).events.find(x => x.name === 'Acro exams').pack, 'none'); await done(p);
});
