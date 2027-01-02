// Staff leave (0101): the checks, Natasha's decisions, leave in advance, the management calendar and who can see what.
// The scenarios are the ones in the leave brief. Made-up staff only; each test runs in a transaction that is rolled back. Run: npm run test:features
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = n => '00000000-0000-0000-0000-0000000000' + n, WHO = { owner: 'a1', manager: 'a2', desk: 'a3', teacher: 'a4', stranger: 'a5' };
const S = { owner: U('b1'), manager: U('b2'), desk: U('b3'), teacher: U('b4'), other: U('b6') };
const run = (who, sql, setup = '') => { const r = spawnSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env, input: `begin; ${BASE} ${setup} set local role ${who === 'anon' ? 'anon' : 'authenticated'}; set local request.jwt.claims = '${JSON.stringify(who === 'anon' ? { role: 'anon' } : { role: 'authenticated', sub: U(WHO[who]) })}'; ${sql}; rollback;` }); return { ok: r.status === 0, out: String(r.stdout).trim(), err: String(r.stderr).trim() }; };
const yes = (...a) => { const r = run(...a); assert.ok(r.ok, r.err); return r.out; }, no = (...a) => { const r = run(...a); assert.equal(r.ok, false, a[1] + ' was allowed'); return r.err; };
const j = o => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
before(() => execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'ignore' }));

// Natasha is the owner b1. Dates are moved out of the way so the tests don't depend on today's date; each test adds the key dates it needs.
const week = (days, from = '09:00', to = '15:00') => JSON.stringify(days.map(day => ({ day, start: from, end: to })));  // 6 hours a day
const BASE = `update settings set value = value || '{"approver":"${S.owner}"}' where key = 'leave';
  update calendar_items set leave_check = false; delete from calendar_items where kind = 'holiday';
  insert into staff_employment (staff_id, basis, leave_group, pattern) values
    ('${S.teacher}', 'part_time', 'teacher', '${week([0, 1, 2, 3, 4])}'), ('${S.other}', 'part_time', 'teacher', '${week([0, 1, 2, 3, 4])}'),
    ('${S.manager}', 'full_time', 'manager', '${week([0, 1, 2, 3, 4])}'), ('${S.desk}', 'part_time', 'manager', '${week([0, 1, 2, 3, 4])}');
  insert into leave_balances (staff_id, kind, hours, as_of) values ('${S.teacher}', 'annual', 20, current_date), ('${S.manager}', 'annual', 80, current_date), ('${S.desk}', 'annual', 80, current_date);`;
// the Monday at least n days away, and that Monday + 4 (a normal Monday to Friday week)
const mon = n => `(current_date + ${n} + ((8 - extract(isodow from current_date + ${n})::int) % 7))`;
const wk = (n, extra = {}) => `${j({ kind: 'annual', understood: true, cover_tried: false, ...extra })} || jsonb_build_object('first_day', ${mon(n)}, 'last_day', ${mon(n)} + 4)`;
const check = (who, p, setup = '') => JSON.parse(yes(who, `select leave_check(${p})`, setup));
const item = (r, key) => r.items.find(i => i.key === key) || {};

test('1. 20 hours now, leave in 8 weeks needing 30: about 38.5 by then, so it passes', () => {
  const r = check('teacher', wk(56)); assert.equal(r.ok, true, JSON.stringify(r.items)); assert.equal(r.hours, 30);
  assert.ok(r.projected > 37 && r.projected < 39.5, String(r.projected)); assert.equal(item(r, 'balance').state, 'pass');
  const s = JSON.parse(yes('teacher', `select leave_submit(${wk(56)})`)); assert.equal(s.saved, true); assert.match(s.ref, /^LV-/);
});
test('2. 5 hours now, leave in 6 weeks needing 30: short about 11, offered the three choices', () => {
  const low = `update leave_balances set hours = 5 where staff_id = '${S.teacher}';`, r = check('teacher', wk(42), low);
  assert.equal(r.ok, false); assert.equal(item(r, 'balance').state, 'choose'); assert.ok(r.short > 10 && r.short < 12.5, String(r.short));
  assert.match(item(r, 'balance').text, /shorten your dates, ask for the remaining [\d.]+ hours unpaid, or ask for leave in advance/);
  assert.equal(JSON.parse(yes('teacher', `select leave_submit(${wk(42)})`, low)).saved, undefined, 'sent without a choice');
  assert.match(yes('teacher', `select leave_submit(${wk(42, { choice: 'unpaid_rest' })}); select unpaid_hours::int || ' ' || status from leave_requests`, low), /\n1[12] ready$/);
});
test('3. works Mon, Tue, Thu, Fri and Sat, asks for Monday to Sunday: Wednesday and Sunday are not counted, Saturday is', () => {
  const pat = `update staff_employment set pattern = '${week([0, 1, 3, 4, 5])}' where staff_id = '${S.teacher}';`;
  const r = check('teacher', `${j({ kind: 'annual', understood: true })} || jsonb_build_object('first_day', ${mon(56)}, 'last_day', ${mon(56)} + 6)`, pat); assert.equal(r.hours, 30);
  assert.equal(check('teacher', `${j({ kind: 'annual', understood: true })} || jsonb_build_object('first_day', ${mon(56)} + 2, 'last_day', ${mon(56)} + 2)`, pat).items.find(i => i.key === 'hours').state, 'fix');
  const half = check('teacher', `${j({ kind: 'annual', understood: true, part_from: '12:00', part_to: '17:00' })} || jsonb_build_object('first_day', ${mon(56)}, 'last_day', ${mon(56)})`, pat); assert.equal(half.hours, 3);
  const ph = `insert into calendar_items (title, kind, start_date) select 'Public holiday', 'holiday', ${mon(56)};`;
  assert.equal(check('teacher', `${j({ kind: 'annual', understood: true })} || jsonb_build_object('first_day', ${mon(56)}, 'last_day', ${mon(56)} + 6)`, pat + ph).hours, 24, 'a public holiday is left out');
});
test('4. unpaid leave with annual leave available: asked to use annual leave first, never switched', () => {
  const r = check('teacher', wk(56, { kind: 'unpaid' })); assert.equal(r.ok, false); assert.equal(item(r, 'annual_first').reason_needed, true);
  assert.equal(yes('teacher', `select leave_submit(${wk(56, { kind: 'unpaid', reasons: { annual_first: 'Saving it for December' } })}); select kind from leave_requests`).split('\n').pop(), 'unpaid');
});
test('5. one week\'s notice: flagged, and can be sent with a reason', () => {
  const plenty = `update leave_balances set hours = 80 where staff_id = '${S.teacher}';`;
  const r = check('teacher', wk(7), plenty); assert.equal(item(r, 'notice').state, 'flag'); assert.equal(r.ok, false);
  assert.equal(check('teacher', wk(7, { reasons: { notice: 'Family wedding, just found out' } }), plenty).ok, true);
});
test('6. a grading Saturday: flagged, never declined', () => {
  const pat = `update staff_employment set pattern = '${week([0, 1, 2, 3, 4, 5])}' where staff_id = '${S.teacher}'; insert into calendar_items (title, kind, start_date, leave_check) select 'Grading', 'staff', ${mon(56)} + 5, true;`;
  const p = `${j({ kind: 'annual', understood: true })} || jsonb_build_object('first_day', ${mon(56)} + 5, 'last_day', ${mon(56)} + 5)`, r = check('teacher', p, pat);
  assert.equal(item(r, 'clash').state, 'flag'); assert.match(item(r, 'clash').text, /Grading Sat/);
  assert.equal(yes('teacher', `select leave_submit(${p} || '{"reasons":{"clash":"Sister''s wedding"}}'); select status from leave_requests`, pat).split('\n').pop(), 'ready');
  const camp = `update calendar_items set leave_check = true where kind = 'school';`;  // camps: Mon, Wed, Thu of school holidays
  const sh = yes('teacher', `select start_date from calendar_items where kind = 'school' and start_date > current_date order by 1 limit 1`);
  if (sh) { const q = check('teacher', `${j({ kind: 'annual', understood: true })} || jsonb_build_object('first_day', '${sh}'::date, 'last_day', '${sh}'::date + 6)`, camp); assert.equal(item(q, 'clash').state, 'flag'); }
});
test('7. sick after a shift has started: accepted, with no notice, balance, clash or cover checks', () => {
  const sick = `insert into shifts (staff_id, date, start_time, end_time, status) values ('${S.teacher}', current_date, '06:00', '23:00', 'published');`;
  const r = check('teacher', `jsonb_build_object('kind', 'personal', 'first_day', current_date, 'last_day', current_date)`, sick); assert.equal(r.ok, true, JSON.stringify(r.items));
  assert.deepEqual(r.items.map(i => i.key).sort(), ['details', 'hours']); assert.equal(r.hours, 17, 'a day outside their agreed days counts the rostered shift');
  assert.equal(JSON.parse(yes('teacher', `select leave_submit(jsonb_build_object('kind', 'personal', 'first_day', current_date - 1, 'last_day', current_date))`, sick)).saved, true, 'yesterday too');
});
test('8. a casual asking for annual leave is sent to the unavailable dates form', () => {
  const r = check('teacher', wk(56), `update staff_employment set basis = 'casual' where staff_id = '${S.teacher}';`); assert.equal(r.casual, true); assert.match(r.items[0].text, /unavailable dates form/);
  assert.equal(yes('teacher', `insert into staff_unavailable (first_day, last_day, note) values (current_date + 3, current_date + 4, 'Exams'); select staff_id || ' ' || deputy_state from staff_unavailable`, `update staff_employment set basis = 'casual' where staff_id = '${S.teacher}';`), `${S.teacher} queued`);
  no('teacher', `insert into staff_unavailable (staff_id, first_day, last_day) values ('${S.other}', current_date + 3, current_date + 4)`);
});
test('9. a 17-year-old asks for leave in advance: approved only once they and a parent or guardian sign', () => {
  const young = `update staff_employment set dob = current_date - interval '17 years' where staff_id = '${S.teacher}'; update leave_balances set hours = 5 where staff_id = '${S.teacher}';`;
  const send = `select leave_submit(${wk(42, { choice: 'advance' })});`, id = `(select id from leave_requests limit 1)`;
  const out = yes('owner', `select leave_decide(${id}, 'approve')::text; select status || ' ' || (agreement ->> 'needs_guardian') || ' ' || length(guardian_token) from leave_requests`, young + `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; ${send} reset role;`);
  assert.match(out, /agreement true 64$/);
  assert.match(yes('owner', `select agreement ->> 'text' from leave_requests`, young + `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; ${send} set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a1')}"}'; select leave_decide(${id}, 'approve'); reset role;`), /clause 21\.4[\s\S]*deducted from their final pay/);
  const signed = yes('teacher', `select leave_sign(${id}, 'Test Teacher'); select status from leave_requests`, young + `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; ${send} set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a1')}"}'; select leave_decide(${id}, 'approve'); reset role;`);
  assert.equal(signed.split('\n').pop(), 'agreement', 'still waiting for the parent or guardian');
  const done = yes('anon', `select leave_guardian_get(current_setting('t.tok')) ->> 'staff'; select leave_guardian_sign(current_setting('t.tok'), 'Pat Parent'); reset role; select status || ' ' || (agreement ->> 'guardian_name') from leave_requests`, young + `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; ${send} set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a1')}"}'; select leave_decide(${id}, 'approve'); set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; select leave_sign(${id}, 'Test Teacher'); reset role; select set_config('t.tok', (select guardian_token from leave_requests limit 1), true);`);
  assert.match(done, /\nTest\nt\n/); assert.equal(done.split('\n').pop(), 'approved Pat Parent');
  no('anon', `select leave_guardian_sign('${'x'.repeat(64)}', 'Someone')`);
});
const sent = (who, p) => `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U(WHO[who])}"}'; select leave_submit(${p}); reset role;`;
test('11. approved leave cancelled: closed in the hub and queued for Deputy', () => {
  const out = yes('teacher', `select leave_cancel((select id from leave_requests limit 1)); select status || ' ' || deputy_state from leave_requests`, sent('teacher', wk(56)) + `update leave_requests set status = 'approved', deputy_id = 77, deputy_state = 'sent';`);
  assert.equal(out.split('\n').pop(), 'cancelled queued');
});
test('one teacher away at a time: the second is shown the dates and can still send with a reason', () => {
  const first = `insert into leave_requests (staff_id, kind, first_day, last_day, hours, status) select '${S.other}', 'annual', ${mon(56)}, ${mon(56)} + 2, 18, 'approved';`;
  const r = check('teacher', wk(56), first); assert.equal(item(r, 'away').state, 'flag'); assert.match(item(r, 'away').text, /Another teacher/); assert.doesNotMatch(item(r, 'away').text, /New Teacher/, 'names the dates, not the person');
  assert.equal(check('teacher', wk(56, { reasons: { away: 'Booked before I knew' } }), first).ok, true);
  assert.equal(item(check('teacher', `jsonb_build_object('kind', 'personal', 'first_day', ${mon(56)}, 'last_day', ${mon(56)})`, first), 'away').state, undefined, 'sick leave is never held back');
});
test('12. a manager overlapping the other manager\'s approved leave: shown the clash, can send with a reason', () => {
  const other = `insert into leave_requests (staff_id, kind, first_day, last_day, hours, status) select '${S.desk}', 'annual', ${mon(56)} + 3, ${mon(56)} + 8, 24, 'approved';`;
  const r = check('manager', wk(56), other); assert.match(item(r, 'away').text, /other studio manager/); assert.equal(r.ok, false);
  assert.equal(check('manager', wk(56, { reasons: { away: 'Overseas wedding' } }), other).ok, true);
});
test('13. a manager off sick while the other is on leave: accepted, and Natasha is told', () => {
  const other = `insert into leave_requests (staff_id, kind, first_day, last_day, hours, status) select '${S.desk}', 'annual', current_date, current_date + 3, 24, 'approved';`;
  const r = check('manager', `jsonb_build_object('kind', 'personal', 'first_day', current_date, 'last_day', current_date)`, other); assert.equal(r.ok, true); assert.equal(item(r, 'no_manager').state, 'flag');
});
test('14. the management calendar: managers see "Away" for each other, never the type or reason; others can\'t open it', () => {
  const other = `insert into leave_requests (staff_id, kind, first_day, last_day, hours, status, note) select '${S.desk}', 'personal', current_date + 3, current_date + 4, 12, 'approved', 'Surgery';`;
  const cal = yes('manager', `select leave_away(current_date, current_date + 30)`, other); assert.doesNotMatch(cal, /personal|Surgery|kind|note/); assert.equal(JSON.parse(cal).away.length, 1);
  no('teacher', 'select leave_away(current_date, current_date + 30)'); assert.equal(yes('manager', 'select count(*) from leave_requests', other), '0', 'managers cannot read each other\'s requests');
  assert.equal(yes('owner', 'select count(*) from leave_requests', other), '1');
});
test('only Natasha decides; declines need a reason; the person is told in writing', () => {
  const s = sent('teacher', wk(56)), id = '(select id from leave_requests limit 1)';
  assert.match(no('manager', `select leave_decide(${id}, 'approve')`, s), /Only Natasha/);
  assert.match(no('owner', `select leave_decide(${id}, 'decline')`, s), /reason/);
  assert.match(no('owner', `select leave_decide(${id}, 'approve')`, `update settings set value = value || '{"approver":"${S.desk}"}' where key = 'leave';` + s), /Only Natasha/, 'another owner is not the approver');
  const out = yes('teacher', `select string_agg(title, '|' order by title) from staff_messages where title like '%approved'`, s + `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a1')}"}'; select leave_decide(${id}, 'approve'); reset role;`);
  assert.match(out, /approved$/);
  assert.match(no('teacher', `select leave_decide(${id}, 'question', 'x')`, s), /Only Natasha/);
});
test('staff can\'t write requests directly, read anyone else\'s, or see a private call request', () => {
  no('teacher', `insert into leave_requests (staff_id, kind, first_day, last_day) values ('${S.teacher}', 'annual', current_date + 60, current_date + 61)`);
  no('teacher', `update leave_requests set status = 'approved'`, sent('teacher', wk(56)));
  no('anon', 'select leave_check(\'{}\')');
  const priv = yes('teacher', 'select leave_private_contact(); select count(*) from staff_messages where kind = \'private\''); assert.match(priv, /^0468 656 863/, 'they are given Natasha\'s number');
  assert.equal(priv.split('\n').pop(), '0', 'not even their own');
  assert.equal(yes('owner', `select count(*) from staff_messages where kind = 'private'`, `set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${U('a4')}"}'; select leave_private_contact(); reset role;`).split('\n').pop(), '1');
  assert.equal(yes('teacher', `select count(*) from leave_balances`), '1'); assert.equal(yes('desk', `select count(*) from leave_balances`), '1', 'only their own balance');
});
test('incomplete or unworkable requests are never saved, so Natasha only sees checked ones', () => {
  assert.equal(JSON.parse(yes('teacher', `select leave_submit(${j({ kind: 'annual' })})`)).ok, false);
  assert.equal(check('teacher', wk(56, { understood: false })).items[0].state, 'fix');
  const nobal = check('teacher', wk(56), `delete from leave_balances where staff_id = '${S.teacher}';`); assert.equal(item(nobal, 'balance').state, 'unknown', 'no balance: never a pass');
  const old = check('teacher', wk(56), `update leave_balances set as_of = current_date - 90 where staff_id = '${S.teacher}';`); assert.equal(item(old, 'balance').state, 'unknown');
  const cover = `insert into shifts (staff_id, date, start_time, end_time, status) select '${S.teacher}', ${mon(56)}, '16:00', '18:00', 'published';`;
  assert.equal(item(check('teacher', wk(56), cover), 'cover').state, 'fix'); assert.equal(item(check('teacher', wk(56, { cover: 'Sam can take Monday' }), cover), 'cover').state, 'pass');
  assert.equal(item(check('teacher', wk(56, { cover_tried: true }), cover), 'cover').state, 'flag');
  assert.equal(yes('teacher', 'select count(*) from leave_requests'), '0');
});
