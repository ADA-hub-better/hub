// The real payment function, run against the local test database and a pretend Stripe. Run: npm run test:security
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), PGPORT = process.env.PGPORT || '54329';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT, PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const sql = q => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { env }).toString().trim();
const URL_ = 'http://127.0.0.1:8791', WH = 'whsec_test', REF = 'PAYFN001', B = ref => `insert into event_bookings (ref, event_id, group_id, family_id, student_id, amount, status, email, child_first) select '${ref}', event_id, id, '00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000c1', 80, 'pending', 'ann@example.com', 'Ava' from event_groups where name = 'Day 2'`;
let p, log = '';
const call = (b, h = {}) => fetch(URL_, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: h }).then(async r => ({ code: r.status, ...(await r.json()) }));
const hook = (o, secret = WH, at = Math.floor(Date.now() / 1000)) => { const b = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', amount_total: 8000, currency: 'aud', metadata: { ref: REF }, ...o } } }); return call(b, { 'stripe-signature': `t=${at},v1=${createHmac('sha256', secret).update(at + '.' + b).digest('hex')}` }); };
const made = () => fetch(URL_ + '/__made').then(r => r.json());
before(async () => {
  execFileSync(here + 'db.sh', { env, stdio: 'ignore' });
  sql(`delete from event_bookings; ${B(REF)}`);
  p = spawn(process.env.DENO || 'deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', here + 'fn-host.ts', 'pay'], { env: { ...env, PORT: '8791', STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_WEBHOOK_SECRET: WH }, cwd: here });
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  for (let i = 0; i < 100 && p.exitCode === null; i++) { try { await fetch(URL_ + '/__made'); return; } catch { await new Promise(r => setTimeout(r, 300)); } } throw new Error('did not start: ' + log);
});
after(() => p?.kill());

test('paying again after going back uses the same payment page', async () => {
  const both = await Promise.all([call({ act: 'checkout', ref: REF }), call({ act: 'checkout', ref: REF })]);
  const again = await call({ act: 'checkout', ref: REF });
  assert.ok(again.ok, JSON.stringify(again) + log); assert.equal(new Set([...both, again].map(x => x.url)).size, 1); assert.equal((await made()).length, 1);
});
test('the child\'s name is not sent to Stripe', async () => { await call({ act: 'checkout', ref: REF }); const sent = JSON.stringify(await made()); assert.match(sent, /Test Camp/); assert.ok(!sent.includes(sql(`select child_first from event_bookings where ref='${REF}' limit 1`)), sent); });
test('the price sent to Stripe is the database price', async () => { await call({ act: 'checkout', ref: REF, amount: 1 }); assert.equal((await made())[0]['line_items[0][price_data][unit_amount]'], '8000'); });
test('fake, badly signed and old payment messages are refused', async () => {
  assert.equal((await hook({}, 'wrong')).code, 400); assert.equal((await hook({}, WH, 1000)).code, 400); assert.equal((await call('{}', { 'stripe-signature': 't=1,v1=zz' })).code, 400);
  assert.equal(sql(`select status from event_bookings where ref = '${REF}'`), 'pending');
});
test('a payment of the wrong amount does not book them in', async () => { assert.equal((await hook({ amount_total: 100 })).code, 200); assert.equal(sql(`select status from event_bookings where ref = '${REF}'`), 'pending'); });
test('if the hub cannot save a payment it tells Stripe to try again', async () => {
  sql('alter function event_paid(text, text, bigint) rename to event_paid_x; notify pgrst'); await new Promise(r => setTimeout(r, 700));
  const r = await hook({}); sql('alter function event_paid_x(text, text, bigint) rename to event_paid; notify pgrst'); await new Promise(r => setTimeout(r, 700));
  assert.equal(r.code, 500);
});
test('a real payment books them in once, and a second one makes a refund to-do', async () => {
  await hook({}); await hook({}); assert.equal(sql(`select status from event_bookings where ref = '${REF}'`), 'paid'); const n = sql('select count(*) from tasks');
  await hook({ id: 'cs_2' }); assert.equal(+sql('select count(*) from tasks'), +n + 1);
  assert.equal((await call({ act: 'checkout', ref: REF })).ok, false);
});
test('only owners can see the payment set-up', async () => assert.equal((await call({ act: 'status' })).code, 403));
