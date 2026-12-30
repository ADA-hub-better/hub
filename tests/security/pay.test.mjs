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

// the 7-day class pass (0056_class_pass_pay.sql)
const PASS = (kids, o = {}) => JSON.parse(sql(`select pass_request('${JSON.stringify({ parent_first: 'Cat', parent_last: 'Zed', mobile: o.mobile || '0422000555', email: 'cat@example.com', consent: true, consent_v: 'x', key: o.key || crypto.randomUUID(), price: 35, ...(o.p || {}), kids: kids.map(k => ({ first: k, last: 'Zed', year: '2', ...(o.cls ? { class_id: o.cls } : {}) })) })}'::jsonb)`));
const paid = (ref, cents, id = 'cs_p') => hook({ id, amount_total: cents, metadata: { ref } }), st = ref => sql(`select string_agg(distinct pay_status, ',') from pass_requests where pay_ref='${ref}'`);
test('class pass: one payment for all the children, priced by the database, with no child\'s name', async () => {
  sql(`delete from pass_requests; insert into settings (key,value) values ('pass','{"price":35}'),('stripe','{"stripe_on":true}') on conflict (key) do update set value=excluded.value`);
  const r = PASS(['Kitty', 'Tommo']); assert.deepEqual([r.total, r.pay, r.full], [70, true, false]); const c = await call({ act: 'checkout', ref: r.ref, amount: 1 }); assert.ok(c.ok, JSON.stringify(c) + log);
  const m = (await made()).at(-1); assert.deepEqual([m['line_items[0][price_data][unit_amount]'], m['line_items[1][price_data][unit_amount]'], m['metadata[ref]']], ['3500', '3500', r.ref]); assert.match(m.success_url, new RegExp(`/book/\\?paid=${r.ref}$`)); assert.match(m.cancel_url, new RegExp(`/book/\\?cancelled=${r.ref}$`)); assert.doesNotMatch(JSON.stringify(m), /Kitty|Tommo/);
  assert.equal((await call({ act: 'checkout', ref: r.ref })).url, c.url, 'going back opens the same page');
  assert.equal((await paid(r.ref, 100)).code, 200); assert.equal(st(r.ref), 'pending', 'the wrong amount pays for nothing'); assert.equal(sql(`select pass_pay_status('${r.ref}')`), 'pending');
  await paid(r.ref, 7000); assert.equal(st(r.ref), 'paid'); assert.equal(sql(`select pass_pay_status('${r.ref}')`), 'paid'); assert.equal((await call({ act: 'checkout', ref: r.ref })).ok, false, 'cannot be paid twice');
  const n = () => +sql(`select count(*) from tasks where title like '%${r.ref}%'`), was = n(); await paid(r.ref, 7000); assert.equal(n(), was, 'Stripe saying it again is fine'); await paid(r.ref, 7000, 'cs_other'); assert.equal(n(), was + 1, 'a second payment is a refund to-do'); });
test('class pass: the same answers sent again are the same booking', () => { const key = 'the-same-answers-again', a = PASS(['Kitty'], { key, mobile: '0422000556' }), b = PASS(['Kitty'], { key, mobile: '0422000556' }); assert.equal(a.ref, b.ref); assert.equal(b.pay, true); assert.equal(sql(`select count(*) from pass_requests where booking_key='${key}'`), '1'); });
test('class pass: a new try replaces the unpaid one, but paying the old page still counts', async () => { const a = PASS(['Kitty'], { mobile: '0422000557' }), b = PASS(['Kitty'], { mobile: '0422000557' }), s = r => sql(`select status from pass_requests where pay_ref='${r}'`); assert.equal(s(a.ref), 'declined'); assert.equal(s(b.ref), 'new'); assert.equal((await call({ act: 'checkout', ref: a.ref })).ok, false); await paid(a.ref, 3500, 'cs_old'); assert.equal(s(a.ref), 'new'); assert.equal(st(a.ref), 'paid'); });
test('class pass: a full class is not charged, a changed price is shown first, and with card payments off they pay at the studio', () => {
  const c = sql('select id from classes where active order by id limit 1'); sql(`update classes set capacity=0 where id='${c}'`); const f = PASS(['Kitty'], { cls: c, mobile: '0422000558' }); assert.deepEqual([f.full, f.pay, f.total, f.ref], [true, false, 0, null]); assert.equal(sql("select wait from pass_requests where mobile='0422000558'"), 't'); sql(`update classes set capacity=12 where id='${c}'`);
  assert.throws(() => PASS(['Kitty'], { mobile: '0422000559', p: { price: 20 } }), /price has changed/);
  sql(`update settings set value='{}' where key='stripe'`); const s = PASS(['Kitty'], { mobile: '0422000560' }); assert.deepEqual([s.pay, s.total, st(s.ref)], [false, 35, 'studio']);
  sql(`update settings set value='{}' where key='pass'`); const z = PASS(['Kitty'], { mobile: '0422000561', p: { price: '' } }); assert.deepEqual([z.pay, z.total, z.ref], [false, 0, null]); });
test('class pass: nobody signed in can mark one paid, and only an owner sets the price', () => {
  const as = (w, q) => sql(`set role authenticated; set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000${w}","role":"authenticated"}'; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000${w}'; ${q}`);
  assert.throws(() => as('a1', "update pass_requests set pay_status='paid'"), /recorded by Stripe/); assert.throws(() => as('a1', "insert into pass_requests (parent_first,mobile,child_first,pay_status) values ('A','0400000000','B','paid')"), /recorded by Stripe/); as('a1', "update pass_requests set status='waitlist' where mobile='0422000561'");
  assert.throws(() => as('a1', "select pass_paid('x','y',1)"), /permission denied/); assert.throws(() => as('a2', "insert into settings (key,value) values ('pass','{\"price\":1}') on conflict (key) do update set value=excluded.value"), /Only an owner|row-level/); as('a1', "insert into settings (key,value) values ('pass','{\"price\":35.5}') on conflict (key) do update set value=excluded.value"); assert.throws(() => as('a1', `update settings set value='{"price":-5}' where key='pass'`), /between/); });
