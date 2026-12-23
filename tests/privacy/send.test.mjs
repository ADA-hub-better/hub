// What really goes out: the real edge functions, the test database, and a pretend GHL and Claude that keep what they were given. Nothing is sent.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { spawn, execFileSync } from 'node:child_process'; import { createHmac } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const sec = fileURLToPath(new URL('../security/', import.meta.url)), env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const sql = q => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { env }).toString().trim(), U = x => '00000000-0000-0000-0000-0000000000' + x, F1 = U('f1'), F2 = U('f2');
const b = x => Buffer.from(x).toString('base64url'), token = sub => { const h = b('{"alg":"HS256","typ":"JWT"}') + '.' + b(JSON.stringify({ role: 'authenticated', sub: U(sub) })); return h + '.' + createHmac('sha256', 'local-test-secret-local-test-secret-1234').update(h).digest('base64url'); };
const ps = [], G = 'http://127.0.0.1:8795', A = 'http://127.0.0.1:8797';
const start = async (name, port, extra) => { let log = ''; const p = spawn(process.env.DENO || 'deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', sec + 'fn-host.ts', name], { env: { ...env, PORT: String(port), ...extra }, cwd: sec }); ps.push(p); p.stderr.on('data', d => log += d);
  for (let i = 0; i < 100 && p.exitCode === null; i++) { try { await fetch(`http://127.0.0.1:${port}/__sent`); return; } catch { await new Promise(r => setTimeout(r, 300)); } } throw new Error('did not start: ' + log); };
before(async () => { execFileSync(sec + 'db.sh', { env, stdio: 'ignore' }); await start('ghl', 8795, { GHL_TOKEN: 'fake', GHL_LOCATION_ID: 'fake' }); await start('ai', 8797, { ANTHROPIC_API_KEY: 'fake' });
  sql(`insert into automations (key,flow,name,description,channel,body) values ('news','care','News','','email','x'); update automations set approved_at=now(), approved_by='${U('b1')}', mode='send'`); });
after(() => ps.forEach(p => p.kill()));
const post = (u, body, who) => fetch(u, { method: 'POST', body: JSON.stringify(body), headers: who ? { Authorization: 'Bearer ' + token(who) } : {} }).then(r => r.json()), sent = u => fetch(u + '/__sent').then(r => r.json());
const row = (auto, ch, to, f = F1) => sql(`insert into outbox (automation,family_id,channel,to_name,to_addr,subject,body,status) values ('${auto}','${f}','${ch}','Ann Alpha','${to}','Hi','Hello Ann','queued') returning id`);
const force = id => sql(`update outbox set status='queued' where id='${id}'`);
const send = async id => { force(id); const n = (await sent(G)).length, r = await post(G, { act: 'send-one', id }, 'a1'); return { r, out: (await sent(G)).slice(n) }; };
const T = '0411000001', E = 'ann@example.com';

test('a marketing text says how to stop; a booking text does not', async () => {
  const m = await send(row('birthday', 'sms', T)); assert.ok(m.r.ok, JSON.stringify(m.r)); assert.equal(m.out[0].message, 'Hello Ann\nReply STOP to opt out');
  const s = await send(row('pass_welcome', 'sms', T)); assert.equal(s.out[0].message, 'Hello Ann'); });
test('a marketing email has a working unsubscribe link, in both versions of the email', async () => {
  const m = await send(row('news', 'email', E)); assert.ok(m.r.ok, JSON.stringify(m.r)); const link = m.out[0].message.match(/unsub\/\?t=(\w{32})/); assert.ok(link, m.out[0].message); assert.ok(m.out[0].html.includes(link[0]));
  assert.deepEqual(await post(G, { op: 'look', t: link[1] }), { ok: true, email: 'a**@example.com', unsubscribed: false });
  assert.equal((await post(G, { op: 'unsub', t: link[1] })).unsubscribed, true); assert.equal(sql("select why from mail_suppress where email='ann@example.com'"), 'Unsubscribe link');
  const again = await send(row('news', 'email', E)); assert.equal(again.out.length, 0); assert.match(again.r.error, /unsubscribed|Already/);
  assert.equal((await post(G, { op: 'undo', t: link[1] })).unsubscribed, false); });
test('someone who opts out after a message was lined up does not get it', async () => {
  const id = row('birthday', 'sms', T); sql(`insert into text_suppress (mobile9) values ('411000001')`); // the list changed after it was lined up
  const n = (await sent(G)).length, m = { r: await post(G, { act: 'send-one', id }, 'a1') }; m.out = (await sent(G)).slice(n); assert.equal(m.out.length, 0); assert.match(m.r.error, /unsubscribed/); assert.equal(sql(`select status from outbox where id='${id}'`), 'skipped');
  const s = await send(row('pass_welcome', 'sms', T)); assert.equal(s.out.length, 1, 'their own booking message still goes'); sql('delete from text_suppress'); });
test('if the opted-out list cannot be read, marketing waits', async () => {
  sql('revoke execute on function opted_out(text,text) from service_role'); const m = await send(row('birthday', 'sms', T)); sql('grant execute on function opted_out(text,text) to service_role');
  assert.equal(m.out.length, 0); assert.match(m.r.error, /check the opted-out list/); });
test('a family email skips people who unsubscribed and carries the link for the rest', async () => {
  sql(`delete from mail_suppress; insert into mail_suppress (email) values ('${E}'); insert into mail_jobs (id,name,subject,html,status,send_at) values ('${U('77')}','J','Hi','<p>News</p>','sending',now()); insert into mail_items (job,family_id,email,first) values ('${U('77')}','${F1}','Ann@Example.com','Ann'),('${U('77')}','${F2}','bob@example.com','Bob')`);
  const n = (await sent(G)).length; await post(G, { cron: sql('select k from private.cron_key') }); const out = (await sent(G)).slice(n).filter(x => x.type === 'Email');
  assert.equal(out.length, 1); assert.equal(out[0].contactId, 'c-bob@example.com'); assert.match(out[0].message, /Unsubscribe: https:.*unsub\/\?t=\w+/); assert.equal(sql("select status from mail_items where family_id='" + F1 + "'"), 'skipped'); });
test('Claude never gets the child\'s name for a report card, and the name is back in the answer', async () => {
  const r = await post(A, { act: 'report', first: 'Ava', last: 'Alpha', discipline: 'acro', level: 'Level 2', result: 'Pass', stars: ['Bridge'], notes: 'Ava Alpha was brave. Ava\'s bridge is strong. Avast!' }, 'a1'); assert.ok(r.ok, JSON.stringify(r));
  const got = JSON.stringify(await sent(A)); assert.ok(!/Ava\b|Alpha/.test(got), got); assert.match(got, /\{child\} was brave. \{child\}'s bridge/); assert.equal(r.strengths, 'Ava shone.'); assert.equal(r.comment, 'Well done Ava!'); });
test('phone alerts never carry what happened in an incident', () => { const p = readFileSync(sec + '../../supabase/functions/push/index.ts', 'utf8'); assert.ok(!/from\("incidents"\)\.select\("[^"]*what/.test(p)); assert.match(p, /body: "Open the hub to read it\."/); });
