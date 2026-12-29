// Make-ups run out on 31 December of the year the class was missed, as the joining terms say: on the roll (demo hub) and in the parent app's database function.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' }, q = s => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', s], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
let b, web; before(async () => { execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'ignore' }); web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });

test("a parent who can't make it gets a make-up until the end of that class's year", () => {
  const [token, kid] = q("select f.portal_token || ' ' || s.id from families f join students s on s.family_id = f.id where length(f.portal_token) >= 32 and s.status <> 'past' limit 1").split(' ');
  q(`insert into enrolments (student_id, class_id, start_date) select '${kid}', c.id, syd_today() - 30 from classes c where c.active limit 1`);
  const all = JSON.parse(q(`set role anon; select portal_sessions('${token}', 63)`)).filter(x => x.kind === 'regular' && x.student_id === kid && !x.locked), x = all[all.length - 1]; assert.ok(x);
  q(`set role anon; select portal_away('${token}', '${kid}', '${x.class_id}', '${x.date}', '')`);
  assert.equal(q(`select expires_on || ' ' || status from makeups where student_id = '${kid}' and missed_date = '${x.date}'`), x.date.slice(0, 4) + '-12-31 owed'); });

test('the setting for a number of weeks is gone', () => assert.equal(q("select value ? 'makeup_weeks' from settings where key = 'studio'"), 'f'));

test('marking someone away gives a make-up until 31 December, and a closure never moves it', async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 900 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(web.url + '/?demo=1'); await p.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('ascendance-hub-demo')));
  const made = () => p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))); return D.makeups.map(m => [m.id, m.missed_date, m.expires_on]); });
  const c = await p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))), e = D.enrolments.find(e => !e.end_date && D.students.find(s => s.id === e.student_id).status === 'active'), c = D.classes.find(x => x.id === e.class_id), d = new Date(); while ((d.getDay() + 6) % 7 !== c.day) d.setDate(d.getDate() - 1); return { id: c.id, kid: e.student_id, d: d.toLocaleDateString('en-CA') }; });
  const had = (await made()).map(m => m[0]); await p.goto(`${web.url}/?demo=1#/class/${c.id}/${c.d}`); const away = p.locator('#main button', { hasText: /^Away$/ }).first(); await away.waitFor();
  assert.match(await p.locator('#main').innerText(), /make-up to use by 31 December/); await away.click();
  await p.waitForFunction(n => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))).makeups.length > n, had.length);
  const m = (await made()).find(x => !had.includes(x[0])); assert.equal(m[2], m[1].slice(0, 4) + '-12-31');
  await p.goto(web.url + '/?demo=1#/settings'); await p.locator('[data-act=cl-new]').click(); assert.equal(await p.locator('[name=mk]').count(), 0); assert.equal(await p.locator('[name=makeup_weeks]').count(), 0);
  await p.fill('[data-form=cl-new] [name=from]', c.d); await p.fill('[data-form=cl-new] [name=to]', c.d.slice(0, 4) + '-12-31'); await p.click('[data-form=cl-new] .btn.pri'); await p.locator('text=Summer break').first().waitFor();
  assert.equal((await made()).find(x => x[0] === m[0])[2], m[2]); assert.deepEqual(errs, []); await p.context().close(); });
