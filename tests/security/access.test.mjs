// The real messaging function: who may text, reply and read, by permission. Run: npm run test:security
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const URL_ = 'http://127.0.0.1:8793', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = who => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', sub: '00000000-0000-0000-0000-0000000000' + who }); return h + '.' + createHmac('sha256', 'local-test-secret-local-test-secret-1234').update(h).digest('base64url'); };
const call = (who, b) => fetch(URL_, { method: 'POST', body: JSON.stringify(b), headers: who ? { Authorization: 'Bearer ' + token(who) } : {} }).then(async r => ({ code: r.status, ...(await r.json()) }));
const DESK = 'a3', TEACHER = 'a4', STRANGER = 'a5', FAM = '00000000-0000-0000-0000-0000000000f1';
let p, log = '';
before(async () => {
  execFileSync(here + 'db.sh', { env, stdio: 'ignore' });
  p = spawn(process.env.DENO || 'deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', here + 'fn-host.ts', 'ghl'], { env: { ...env, PORT: '8793', GHL_TOKEN: 'fake', GHL_LOCATION_ID: 'fake' }, cwd: here });
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  for (let i = 0; i < 100 && p.exitCode === null; i++) { try { await fetch(URL_ + '/__made'); return; } catch { await new Promise(r => setTimeout(r, 300)); } } throw new Error('did not start: ' + log);
});
after(() => p?.kill());
const acts = [{ act: 'text', family_id: FAM, text: 'hi' }, { act: 'email', family_id: FAM, subject: 'x', text: 'hi' }, { act: 'reply', conv: 't1', text: 'hi' }, { act: 'sync' }, { act: 'send-one', id: FAM }, { act: 'mail-test', job: FAM }];
test('a teacher cannot text, email or read the inbox through the server', async () => { for (const a of acts) assert.equal((await call(TEACHER, a)).code, 403, a.act); });
test('strangers cannot use it at all', async () => { for (const w of [null, STRANGER]) for (const a of acts) assert.equal((await call(w, a)).code, 403, a.act); });
test('front desk still can', async () => { for (const a of acts.slice(0, 5)) { const r = await call(DESK, a); assert.notEqual(r.code, 403, a.act + JSON.stringify(r)); } });
test('each server action asks for its own permission', async () => {
  const sql = q => execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { env }), set = o => sql(`insert into settings values ('access','${JSON.stringify(o)}') on conflict (key) do update set value = excluded.value`);
  try {
    set({ 'inbox.send': { desk: 'read' }, 'automations.queue': { desk: 'read' } }); // reading the inbox, but not sending
    for (const a of acts.filter(a => ['text', 'email', 'reply', 'send-one'].includes(a.act))) assert.equal((await call(DESK, a)).code, 403, a.act); assert.notEqual((await call(DESK, { act: 'sync' })).code, 403);
    for (const act of ['daily-test', 'daily-preview', 'pull', 'mail-start', 'mail-stop', 'mail-resend']) assert.equal((await call(DESK, { act, job: FAM, id: FAM })).code, 403, act);
    set({ 'settings.studio': { desk: 'write' } }); assert.notEqual((await call(DESK, { act: 'daily-preview' })).code, 403);
  } finally { sql(`delete from settings where key = 'access'`); } });
test('a made-up timer key is refused', async () => assert.equal((await call(null, { cron: 'guess' })).code, 403));
