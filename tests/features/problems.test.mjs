// Report a problem and staff certificates: who can see and change them in the database, and both screens. Run: npm run test:features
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

const sent = `insert into problems (id, area, what, by) values ('${U('99')}', 'classes', 'Late start', '${STAFF.teacher}');`;
test('any staff member can report; only they and managers see it', () => {
  for (const w of ['owner', 'manager', 'desk', 'teacher']) assert.equal(yes(w, `insert into problems (area, what) values ('hub', 'x'); select by from problems`), STAFF[w]);
  assert.equal(yes('teacher', 'select count(*) from problems', sent), '1'); assert.equal(yes('manager', 'select count(*) from problems', sent), '1');
  assert.equal(yes('desk', 'select count(*) from problems', sent), '0'); assert.equal(yes('stranger', 'select count(*) from problems', sent), '0'); no('anon', 'select count(*) from problems', sent);
  no('stranger', `insert into problems (area, what) values ('hub', 'x')`); no('desk', `insert into problems (area, what, by) values ('hub', 'x', '${STAFF.teacher}')`); no('desk', `insert into problems (area, what, reply) values ('hub', 'x', 'y')`); no('desk', `insert into problems (area, what, link) values ('hub', 'x', 'javascript:alert(1)')`);
});
test('managers reply in their own name; nobody rewrites or deletes a report', () => {
  assert.equal(yes('manager', `update problems set status = 'fixed', reply = 'Done', reply_by = '${STAFF.owner}'; select status || ' ' || reply_by from problems`, sent), 'fixed ' + STAFF.manager);
  no('manager', `update problems set what = 'Something else'`, sent); assert.equal(yes('teacher', `update problems set status = 'closed'; select status from problems`, sent), 'new'); assert.equal(yes('owner', 'delete from problems; select count(*) from problems', sent), '1');
});
const certs = `insert into staff_certs (staff_id, wwcc_no) values ('${STAFF.teacher}', 'A'), ('${STAFF.desk}', 'B');`;
test('certificates: managers see and change all, everyone else only sees their own', () => {
  assert.equal(yes('manager', 'select count(*) from staff_certs', certs), '2'); assert.equal(yes('teacher', 'select wwcc_no from staff_certs', certs), 'A'); assert.equal(yes('stranger', 'select count(*) from staff_certs', certs), '0'); no('anon', 'select * from staff_certs', certs);
  yes('manager', `insert into staff_certs (staff_id, cpr_expiry) values ('${STAFF.teacher}', '2027-01-01') on conflict (staff_id) do update set cpr_expiry = excluded.cpr_expiry`, certs);
  no('teacher', `insert into staff_certs (staff_id) values ('${STAFF.teacher}')`); assert.equal(yes('teacher', `update staff_certs set wwcc_expiry = '2030-01-01'; select coalesce(wwcc_expiry::text, 'none') from staff_certs`, certs), 'none');
});
const open = async (role, hash, size = { width: 1280, height: 900 }) => { const p = await (await b.newContext({ viewport: size })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); await as(p, role); await p.goto(web.url + '/?demo=1' + hash); await p.reload(); await p.waitForSelector('nav'); return p; };
const as = (p, role) => p.evaluate(role => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff[0].role = role; localStorage.setItem(k, JSON.stringify(D)); }, role);
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true }), fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the screen');
test('on a phone: a teacher reports a problem, a manager sees it on My Day and replies', async () => {
  const p = await open('teacher', '#/problems', { width: 390, height: 844 }); await p.click('[data-act=pb-new]'); await p.selectOption('[name=area]', 'studio'); await p.fill('[name=what]', '<b>Mirror</b> is cracked'); await p.click('[data-form=pb-new] .pri');
  await p.waitForSelector('#main .item'); assert.match(await p.locator('#main').innerText(), /<b>Mirror<\/b> is cracked/); assert.equal(await p.locator('[data-act=pb-open]:visible').count(), 0); await fits(p); await shot(p, 'problems-teacher');
  await as(p, 'admin'); await p.evaluate(() => sessionStorage.setItem('hub', 'admin')) /* this tab was in the instructor hub */; await p.reload() /* first: the open page still holds the old role and would save it back */; await p.goto(web.url + '/?demo=1#/today'); await p.click('.need-row[href="#/problems"]'); await p.click('[data-act=pb-open]'); assert.equal(await p.inputValue('[name=status]'), 'looking');
  await p.fill('[name=reply]', 'Glass is booked for Friday'); await p.click('[data-form=pb-reply] .pri'); await p.waitForSelector('text=Glass is booked for Friday'); await fits(p); await shot(p, 'problems-manager'); assert.deepEqual(p.errs, []); await p.context().close();
});
test('certificates: an expired one is flagged in Settings and on My Day', async () => {
  const p = await open('owner', '#/settings'); await p.click('[data-act=set-tab][data-v=certs]'); await p.locator('.item', { hasText: 'Demo Owner' }).locator('[data-act=cert-edit]').click(); await p.fill('[name=wwcc_no]', 'WWC123'); await p.fill('[name=wwcc_expiry]', '2020-01-01'); await p.fill('[name=first_aid_expiry]', '2090-01-01'); await p.click('[data-form=cert] .pri');
  await p.waitForSelector('.chip.err:has-text("ran out")'); assert.match(await p.locator('#main').innerText(), /not verified yet/); await fits(p); await shot(p, 'certs'); await p.click('.nav a[href="#/today"]'); await p.waitForSelector('h2:has-text("Your certificates")');
  assert.match(await p.locator('#main').innerText(), /Your certificates[\s\S]*Ran out/); await shot(p, 'today'); await p.click('.need-row:has-text("certificate")'); await p.waitForSelector('h2:has-text("Staff certificates")'); assert.deepEqual(p.errs, []); await p.context().close();
});
