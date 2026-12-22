// Attacks on the database rules, with made-up people on a throwaway local Postgres. Run: npm run test:security
// Each attack runs in its own transaction and is rolled back.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-0000000000' + n;
const WHO = { owner: U('a1'), manager: U('a2'), desk: U('a3'), teacher: U('a4'), stranger: U('a5'), unconfirmed: U('a6') };
const EMAIL = { unconfirmed: 'newteacher@example.com' };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: c === 0, out: out.trim(), err: err.trim() })); p.stdin.end(sql); });
const as = who => who === 'anon' ? `set local role anon; set local request.jwt.claims = '{"role":"anon"}';` : who === 'server' ? 'set local role service_role;'
  : `set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[who], email: EMAIL[who] || who + '@example.com' })}';`;
/** Runs setup as the database owner, then sql as that person, then rolls back. */
const run = (who, sql, setup = '') => psql(`begin; ${setup} ${as(who)} ${sql}; rollback;`);
const changed = async (who, sql, look, setup = '') => (await psql(`begin; ${setup} ${as(who)} do $x$ begin ${sql}; exception when others then null; end $x$; reset role; ${look}; rollback;`)).out;
const refused = async (who, sql, msg, setup) => { const r = await run(who, sql, setup); assert.equal(r.ok, false, msg + ' (it was allowed)'); return r.err; };
const allowed = async (who, sql, setup) => { const r = await run(who, sql, setup); assert.ok(r.ok, 'should still work: ' + r.err); return r.out; };
before(() => { if (!process.env.KEEP_DB) execFileSync(fileURLToPath(new URL('./db.sh', import.meta.url)), { env, stdio: 'inherit' }); });

const SIGN = 'c'.repeat(36), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const b64 = t => Buffer.from(t).toString('base64');
const kids = (n = 1) => Array.from({ length: n }, (_, i) => ({ first: 'Kid' + i, last: 'New', age: '7' }));
const book = o => `select event_book('${JSON.stringify({ slug: 'test-camp', parent_first: 'Cat', parent_last: 'New', mobile: '0422000001', email: 'cat@example.com', kids: kids(), sessions: [U('00').slice(0, -3) + '102'], ...o })}'::jsonb)`;
const D1 = '00000000-0000-0000-0000-000000000101', D2 = '00000000-0000-0000-0000-000000000102', GONE = '00000000-0000-0000-0000-000000000103';

// ---- 1, 11, 12: what a parent's link can send to staff screens
test('a signature that carries code is refused', () => refused('anon', `select sign_submit('${SIGN}','Ann Alpha','data:image/png;base64,"><img src=x onerror=alert(1)>')`, 'script in a signature'));
test('a signature that is not a PNG is refused', () => refused('anon', `select sign_submit('${SIGN}','Ann Alpha','data:image/png;base64,${b64('<script>alert(1)</script>')}')`, 'fake PNG'));
test('a certificate that carries code is refused', () => refused('anon', `select sign_cert('${SIGN}','data:image/png;base64,"><img src=x onerror=alert(1)>')`, 'script in a certificate'));
test('a web page dressed up as a PDF is refused', () => refused('anon', `select sign_cert('${SIGN}','data:application/pdf;base64,${b64('<html><script>alert(1)</script>')}')`, 'fake PDF'));
test('a real signature and a real certificate still work', async () => { await allowed('anon', `select sign_submit('${SIGN}','Ann Alpha','${PNG}')`); await allowed('anon', `select sign_cert('${SIGN}','data:application/pdf;base64,${b64('%PDF-1.4 test')}')`); await allowed('anon', `select sign_cert('${SIGN}','data:image/jpeg;base64,/9j/4AAQSkZJRg==')`); });
test('the signing page gets no private studio settings', async () => { const out = await allowed('anon', `select sign_get('${SIGN}')`, `update settings set value = value || '{"daily_to":"private@example.com"}' where key = 'studio';`); assert.ok(!out.includes('private@example.com'), 'daily_to leaked'); assert.ok(out.includes('0432 997 949'), 'phone still shown'); });

// ---- 1: access levels are enforced by the database, not just the menu
for (const [t, w] of [['msg_threads', 'inbox'], ['msg_messages', 'inbox'], ['sign_requests', 'signing links and signatures']])
  test(`a teacher cannot read ${t} (${w})`, async () => { assert.equal(await allowed('teacher', `select count(*) from ${t}`), '0'); assert.equal(await allowed('desk', `select count(*) from ${t}`), '1'); });
test('owners changing the access levels changes what the database allows', async () => { const s = `insert into settings values ('access','{"inbox":{"teacher":"view","desk":"none"}}');`; assert.equal(await allowed('teacher', 'select count(*) from msg_threads', s), '1'); assert.equal(await allowed('desk', 'select count(*) from msg_threads', s), '0'); });
test('a manager whose Settings access was switched off cannot change settings', () => changed('manager', `update settings set value = value || '{"phone":"999"}' where key = 'studio'`, `select value->>'phone' from settings where key = 'studio'`, `insert into settings values ('access','{"settings":{"admin":"none"}}');`).then(v => assert.equal(v, '0432 997 949')));
test('front desk and teachers cannot change prices', async () => { for (const w of ['desk', 'teacher']) assert.equal(await changed(w, 'update plans set weekly_price = 0.01', 'select count(*) from plans where weekly_price < 1'), '0'); });
test('a teacher cannot change the price of a live event', () => changed('teacher', `update event_groups set fee = 1 where id = '${D1}'`, `select fee::int from event_groups where id = '${D1}'`).then(v => assert.equal(v, '80')));

// ---- 1: approvals can't be stepped around
const hold = (st, reason = 'travel', days = 90) => `insert into holds (family_id, student_ids, reason, start_date, end_date, status) values ('${U('f1')}','{${U('c1')}}','${reason}',current_date+1,current_date+1+${days},'${st}')`;
test('a hold outside the terms cannot be saved as approved', () => refused('desk', hold('sent'), 'self-approved hold'));
test('a hold cannot be saved as already signed', () => refused('desk', hold('signed', 'medical', 14), 'pre-signed hold'));
test('a waiting hold cannot be approved by withdrawing it first', () => refused('desk', `update holds set status = 'withdrawn' where id = '${U('d2')}'; update holds set status = 'sent' where id = '${U('d2')}'`, 'two-step approval'));
test('holds inside the terms, and ones waiting for the owner, still work', async () => { await allowed('desk', hold('sent', 'medical', 28)); await allowed('desk', hold('waiting')); await allowed('owner', `update holds set status = 'sent' where id = '${U('d2')}'`); });
const cx = (st, ls, extra = '') => `insert into cancellations (family_id, student_ids, reason, notice_start, last_payment, last_class, status, notice_via${extra ? ', early' : ''}) values ('${U('f1')}','{${U('c1')}}','Moving',current_date,current_date+${ls},current_date+${ls},'${st}','yes'${extra})`;
test('front desk cannot let a family stop early without the owner', async () => { await refused('desk', cx('sent', 3), 'early stop'); await allowed('desk', cx('sent', 30)); await allowed('desk', cx('awaiting', 30)); });
test('a print request cannot start out approved, or be approved by cancelling it first', async () => { await refused('desk', `insert into print_requests (title, status) values ('x','approved')`, 'self-approved'); await refused('manager', `insert into print_requests (id, title) values ('${U('99')}','x'); update print_requests set status = 'cancelled' where id = '${U('99')}'; update print_requests set status = 'approved' where id = '${U('99')}'`, 'two-step approval'); await allowed('manager', `insert into print_requests (title) values ('x')`); });
test('a shared report card cannot be rewritten without approval', () => refused('teacher', `update report_cards set comment = 'changed'`, 'edited after sharing', `insert into report_cards (student_id, status, comment) values ('${U('c1')}','shared','ok');`));

test('an agreed hold cannot be stretched past the terms, but can be shortened', async () => { await refused('desk', `update holds set end_date = end_date + 60 where id = '${U('d1')}'`, 'stretched hold'); await allowed('desk', `update holds set end_date = end_date - 7 where id = '${U('d1')}'`); });
test('notice cannot be cut short after it is saved', async () => { await refused('desk', cx('sent', 30) + `; update cancellations set last_class = current_date + 1`, 'cut short'); await allowed('desk', `insert into cancellations (family_id, student_ids, reason, status) values ('${U('f1')}','{${U('c1')}}','Moving','waiting'); update cancellations set status = 'sent', notice_start = current_date, last_class = current_date + 30, last_payment = current_date + 30`); });
test('a teacher cannot find signing links in the message log', async () => { const s = `insert into outbox (channel, body, status) values ('email','/sign/?t=secret','recorded');`; assert.equal(await allowed('teacher', 'select count(*) from outbox', s), '0'); assert.equal(await allowed('desk', 'select count(*) from outbox', s), '1'); });

// ---- 8: roles and logins
test('nobody can give themselves a role', async () => { for (const w of ['teacher', 'desk', 'manager']) assert.equal(await changed(w, `update staff set role = 'owner' where user_id = auth.uid()`, `select count(*) from staff where role = 'owner'`), '1'); await refused('stranger', `insert into staff (email, name, role, user_id) values ('stranger@example.com','x','owner',auth.uid())`, 'self-added'); });
test('a manager cannot delete an owner', () => changed('manager', `delete from staff where role = 'owner'`, `select count(*) from staff where role = 'owner'`).then(v => assert.equal(v, '1')));
test('a manager cannot make another manager', () => refused('manager', `insert into staff (email, name, role) values ('x@example.com','x','admin')`, 'new manager'));
test('an unconfirmed email cannot claim a staff login', async () => { assert.equal(await allowed('unconfirmed', 'select (link_me()).id is null'), 't'); assert.equal(await allowed('unconfirmed', 'select (link_me()).id is null', `update auth.users set email_confirmed_at = now();`), 'f'); });
test('the history log cannot be edited, deleted or signed as someone else', async () => { assert.equal(await changed('desk', `update audit set action = 'x'`, `select count(*) from audit where action = 'seed'`), '1'); assert.equal(await changed('manager', 'delete from audit', `select count(*) from audit where action = 'seed'`), '1'); await refused('teacher', `insert into audit (action, by) values ('x','${U('b1')}')`, 'forged name'); await allowed('teacher', `insert into audit (action) values ('x') returning id`); });
test('messages can only be queued to a family or staff contact', async () => { await refused('teacher', `insert into outbox (channel, to_addr, body, status) values ('sms','0499999999','hi','queued')`, 'any number'); await allowed('teacher', `insert into outbox (channel, to_addr, body, status, family_id) values ('sms','0411 000 001','hi','queued','${U('f1')}') returning id`); });

// ---- 2, 15: strangers and other families
test('strangers and signed-in non-staff see nothing in any table', async () => { for (const w of ['anon', 'stranger']) { const out = await allowed(w, `do $$ declare t text; n int; begin for t in select tablename from pg_tables where schemaname = 'public' loop begin execute format('select count(*) from %I', t) into n; exception when insufficient_privilege then n := 0; end; if n > 0 then raise exception 'can read %', t; end if; end loop; end $$`); assert.equal(out, ''); } });
test('every table has row level security', async () => assert.equal((await psql(`select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`)).out, '0'));
test('server-only functions are closed to browsers', async () => { for (const f of [`event_paid('x','y',1)`, `conn_get('GMAIL_REFRESH')`, `cron_ok('x')`, 'vapid_get()', `game_view('${U('c1')}')`]) for (const w of ['anon', 'teacher']) await refused(w, `select ${f}`, f); });
test("one family's link cannot reach another family's child", async () => { for (const f of [`portal_update('${'a'.repeat(64)}','${U('c2')}','x',true)`, `portal_game('${'a'.repeat(64)}','${U('c2')}')`, `portal_away('${'a'.repeat(64)}','${U('c2')}','${U('c2')}',current_date,'x')`]) await refused('anon', `select ${f}`, f); });

// ---- 4, 5: bookings
test('a booking takes its price from the database, whatever the page says', async () => assert.match(await allowed('anon', book({ sessions: [D2], amount: 1, total: 1, fee: 1 })), /"total": 80\.?0*/));
test('huge bookings are refused', async () => { await refused('anon', book({ kids: kids(50), sessions: [D2] }), '50 children'); await refused('anon', book({ sessions: Array(200).fill(D2) }), '200 days'); });
test('the same day sent twice is charged once', async () => assert.match(await allowed('anon', book({ sessions: [D2, D2] }), `insert into settings values ('stripe','{"stripe_on":true}');`), /"count": 1\b/));
test('a silly age or a day that has gone is refused', async () => { for (const age of ['-3', '900', 'abc', '1e9']) await refused('anon', book({ kids: [{ first: 'K', age }], sessions: [D2] }), 'age ' + age); await refused('anon', book({ sessions: [GONE] }), 'past day'); });
test('a negative price or total cannot be saved', async () => { await refused('owner', `update event_groups set fee = -5 where id = '${D1}'`, 'negative fee'); await refused('owner', 'update plans set weekly_price = -1', 'negative plan'); });
test('ten people booking the last two places at the same moment: only two get in', async () => {
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => psql(`begin; ${as('anon')} ${book({ sessions: [D1], mobile: '04330000' + (10 + i), kids: [{ first: 'Race' + i }] })}; select pg_sleep(0.6); commit;`)));
  const n = (await psql(`select count(*) from event_bookings where group_id = '${D1}'`)).out; await psql(`delete from event_entries where group_id = '${D1}'; delete from event_bookings where group_id = '${D1}'; delete from families where parent_first = 'Cat'`);
  assert.equal(n, '2', `${r.filter(x => x.ok).length} bookings got in`); });

// ---- 6: payments
const bk = `insert into event_bookings (ref, event_id, group_id, family_id, student_id, amount, status, stripe_session) values ('PAYTEST1','${U('e2')}','${D2}','${U('f1')}','${U('c1')}',80,'pending','cs_1');`;
test('a payment for the wrong amount does not mark a booking paid', () => psql(`begin; ${bk} set local role service_role; select event_paid('PAYTEST1','cs_1',100); reset role; select status from event_bookings where ref = 'PAYTEST1'; rollback;`).then(r => assert.match(r.out, /pending$/)));
test('the right payment marks it paid, once', () => psql(`begin; ${bk} set local role service_role; select event_paid('PAYTEST1','cs_1',8000); select event_paid('PAYTEST1','cs_1',8000); reset role; select status from event_bookings where ref = 'PAYTEST1'; rollback;`).then(r => assert.equal(r.out, '1\n0\npaid')));
test('a second payment for the same booking makes a refund to-do', () => psql(`begin; ${bk} set local role service_role; select event_paid('PAYTEST1','cs_1',8000); select event_paid('PAYTEST1','cs_2',8000); reset role; select count(*) from tasks where title like '%refund%PAYTEST1%'; rollback;`).then(r => assert.match(r.out, /\n1$/)));
test('staff browsers cannot mark a card booking paid', async () => { for (const w of ['teacher', 'manager', 'owner']) assert.equal(await changed(w, `update event_bookings set status = 'paid' where ref = 'PAYTEST1'`, `select status from event_bookings where ref = 'PAYTEST1'`, bk), 'pending'); });
test('sending the same booking twice (back button, double tap) makes one booking', async () => { const k = 'key-0123456789abcdef'; const out = await allowed('anon', `${book({ key: k })}; ${book({ key: k })}`, `insert into settings values ('stripe','{"stripe_on":true}');`); const [a, b] = out.split('\n').filter(x => x[0] === '{').map(x => JSON.parse(x)); assert.equal(a.ref, b.ref); assert.equal(b.again, true); });
test('a payment page is reused, and expired bookings cannot be paid', () => psql(`begin; ${bk} set local role service_role; select checkout_get('PAYTEST1') ->> 'state'; select checkout_put('PAYTEST1', 1, 'cs_9', 'https://pay'); select checkout_get('PAYTEST1') ->> 'url'; reset role; update event_bookings set held_until = now() - interval '1 minute'; set local role service_role; select checkout_get('PAYTEST1') ->> 'state'; rollback;`).then(r => assert.equal(r.out.replace(/\n+/g, '|'), 'new|https://pay|gone')));
test('the page can only learn whether a booking is paid', async () => { assert.equal(await allowed('anon', `select event_booking_status('PAYTEST1')`, bk), 'pending'); assert.equal(await allowed('anon', `select event_booking_status('MADEUP99')`), 'none'); });
