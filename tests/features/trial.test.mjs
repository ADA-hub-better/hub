// Book a trial: a new family with two children, someone already booked, a full class, rebooking, and who can use it. Made-up people, demo hub.
import { describe, it, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { serve } from '../serve.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), SHOT = process.env.SHOTS;
let b, web; before(async () => { web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
const demo = p => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))));
const edit = (p, fn, arg) => p.evaluate(([f, a]) => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); const out = new Function('D', 'a', f)(D, a); localStorage.setItem(k, JSON.stringify(D)); return out; }, [fn, arg]);
const run = (name, fn, phone) => it(name, async () => {
  const c = await b.newContext(phone ? devices['iPhone SE'] : { viewport: { width: 1280, height: 900 } }), p = await c.newPage(), errs = []; p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message));
  p.shot = async n => { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'too wide: ' + n); if (SHOT) await p.screenshot({ path: `${SHOT}/trial-${n}.png`, fullPage: true }); };
  try { await p.goto(web.url + '/?demo=1#/today'); await p.waitForSelector('nav'); await fn(p); assert.deepEqual(errs, []); } finally { await c.close(); } });
const open = async p => { await p.goto('about:blank'); await p.goto(web.url + '/?demo=1#/trial'); await p.waitForSelector('[data-form=trial]'); };
const book = p => p.click('#bkGo'), day = (p, i, n) => p.locator(`.bk-days[data-i="${i}"] .bk-day`).nth(n).click(), time = (p, i) => p.locator(`#bk-t${i} button:not(:disabled)`).first().click();
const parent = async (p, m = '0422 000 111') => { await p.fill('#bk-parent_first', 'Kim'); await p.fill('#bk-parent_last', 'Quill'); await p.fill('#bk-mobile', m); };
const plus6 = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 6); return x.toISOString().slice(0, 10); };

describe('book a trial', { concurrency: 4 }, () => {
for (const phone of [false, true]) run('a new family with two children, on a ' + (phone ? 'phone' : 'computer'), async p => {
  await p.locator('#main [data-act=pass-new]').first().click(); await p.waitForSelector('[data-form=trial]'); const was = await demo(p);
  await book(p); assert.equal(await p.locator('[data-bad]').count(), 5); assert.equal((await demo(p)).trials.length, was.trials.length, 'nothing is saved while boxes are empty');
  await parent(p); await p.fill('#bk-first0', 'Ava'); await p.fill('#bk-med0', 'Nut allergy'); await p.selectOption('#bk-year0', '3'); assert.equal(await p.inputValue('#bk-first0'), 'Ava', 'typing is kept when the classes appear');
  await day(p, 0, 3); await time(p, 0); await p.click('[data-act=bk-more]'); await p.fill('#bk-first1', 'Leo'); await p.fill('#bk-last1', 'Other'); await p.selectOption('#bk-year1', '4'); await p.click('[data-act=bk-same]');
  await p.selectOption('#bk-why', 'Confidence'); await p.fill('#bk-words', 'She is shy at school'); await p.selectOption('#bk-score', '9'); await p.check('#bk-consent'); await p.shot('filled-' + (phone ? 'phone' : 'desk')); await book(p); await p.waitForSelector('#bkDone'); await p.shot('done-' + (phone ? 'phone' : 'desk'));
  const D = await demo(p), f = D.families.find(x => x.parent_last === 'Quill'), ks = D.students.filter(s => s.family_id === f.id), ts = D.trials.filter(t => t.family_id === f.id);
  assert.ok(f.consent_at); assert.deepEqual(ks.map(s => [s.first, s.last, s.school_year, s.status]).sort(), [['Ava', 'Quill', '3', 'trial'], ['Leo', 'Other', '4', 'trial']]); assert.equal(ks.find(s => s.first === 'Ava').medical, 'Nut allergy');
  assert.equal(ts.length, 2); assert.equal(ts[0].pass_start, ts[1].pass_start); assert.equal(ts[0].pass_end, plus6(ts[0].pass_start));
  const c = D.classes.find(x => x.id === ts[0].first_class_id); assert.equal((new Date(ts[0].pass_start + 'T12:00:00Z').getUTCDay() + 6) % 7, c.day, 'starts on a day the class runs');
  assert.equal(D.notes.find(n => n.family_id === f.id).body, 'Trial fact find\nMain reason: Confidence\nHow important is it to them? 9\nWhy: in their words: She is shy at school');
  const out = D.outbox.filter(o => o.family_id === f.id && o.automation === 'pass_welcome'); assert.equal(out.length, 1, 'one message for both'); assert.match(out[0].body, /Ava/); assert.match(out[0].body, /Leo/);
  await p.evaluate(h => { location.hash = h; }, `#/class/${c.id}/${ts[0].pass_start}`); await p.waitForSelector('.roll'); const roll = await p.innerText('.roll'); assert.match(roll, /Ava Quill/); assert.match(roll, /Leo Other/);
}, phone);
run('a family that already has a trial: found, warned, and only booked again when asked', async p => {
  await open(p); await parent(p); await p.fill('#bk-first0', 'Ava'); await p.selectOption('#bk-year0', '3'); await time(p, 0); await book(p); await p.waitForSelector('#bkDone'); const n = (await demo(p)).trials.length;
  await p.click('[data-act=bk-again]'); await parent(p, '+61 422 000 111'); await p.fill('#bk-first0', 'ava'); await p.selectOption('#bk-year0', '3'); await day(p, 0, 2); await time(p, 0); await book(p); await p.waitForSelector('#bkMsg.hf-warn'); assert.match(await p.innerText('#bkMsg'), /already has a trial/); assert.equal((await demo(p)).trials.length, n);
  await book(p); await p.waitForSelector('#bkDone'); let D = await demo(p); assert.equal(D.trials.length, n + 1); assert.equal(D.families.filter(f => f.parent_last === 'Quill').length, 1, 'same mobile, same family'); assert.equal(D.students.filter(s => s.last === 'Quill').length, 1, 'same child');
  await p.click('[data-act=bk-again]'); await p.fill('#bk-q', 'quill'); await p.click('#bkFound [data-act=bk-fam]'); assert.match(await p.innerText('.hf-fam'), /Already booked/); assert.equal(await p.inputValue('#bk-year0'), '3', 'their child is filled in'); await p.shot('found');
});
run('a member stays a member when a brother or sister has a trial', async p => {
  const f = await edit(p, 'return D.families.find(f => f.status === "active" && !D.trials.some(t => t.family_id === f.id)).id'); await open(p); await p.evaluate(h => { location.hash = h; }, '#/family/' + f); await p.click('[data-act=pass-new]'); await p.waitForSelector('.hf-fam');
  await p.fill('#bk-first0', 'Newkid'); await p.selectOption('#bk-year0', 'K'); await time(p, 0); await book(p); await p.waitForSelector('#bkDone'); const D = await demo(p); assert.equal(D.families.find(x => x.id === f).status, 'active'); assert.equal(D.students.find(s => s.first === 'Newkid').family_id, f);
});
run('a full class cannot be picked, and one that fills up while booking is not overbooked', async p => {
  await open(p); await parent(p); await p.fill('#bk-first0', 'Ava'); await p.selectOption('#bk-year0', '3'); await time(p, 0); const id = await p.locator('#bk-t0 [aria-pressed=true]').getAttribute('data-c'), n = (await demo(p)).trials.length;
  await p.evaluate(id => DB.update('classes', id, { capacity: 0 }), id); await book(p); await p.waitForFunction(() => /filled up/.test(document.querySelector('#bkMsg').textContent)); assert.equal((await demo(p)).trials.length, n); assert.equal(await p.inputValue('#bk-first0'), 'Ava');
  const x = p.locator(`#bk-t0 [data-c="${id}"]`); assert.ok(await x.isDisabled()); assert.match(await x.innerText(), /Full/);
});
run('closed days are left out', async p => {
  await edit(p, 'const d = new Date(); const z = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); }; D.settings = D.settings.filter(s => s.key !== "closures").concat({ key: "closures", value: [{ name: "Break", from: z(0), to: z(40) }] })'); await open(p); await p.selectOption('#bk-year0', '3'); assert.match(await p.innerText('#bk-t0'), /No classes/);
});
run('rebooking moves the same trial', async p => {
  await open(p); await parent(p); await p.fill('#bk-first0', 'Ava'); await p.selectOption('#bk-year0', '3'); await time(p, 0); await book(p); await p.waitForSelector('#bkDone'); const D = await demo(p), t = D.trials.find(x => D.families.find(f => f.id === x.family_id).parent_last === 'Quill');
  await p.evaluate(h => { location.hash = h; }, '#/family/' + t.family_id); await p.click('[data-act=bk-move]'); await p.waitForSelector('h1:has-text("Rebook")'); await day(p, 0, 5); await time(p, 0); await p.shot('rebook'); await p.click('[data-form=trial] .btn.pri'); await p.waitForSelector('#bkDone');
  const E = await demo(p), u = E.trials.find(x => x.id === t.id); assert.equal(E.trials.length, D.trials.length); assert.ok(u.pass_start > t.pass_start); assert.equal(u.pass_end, plus6(u.pass_start)); assert.equal(u.status, 'booked');
});
run('teachers do not see it; front desk does', async p => {
  for (const [role, n] of [['teacher', 0], ['desk', 1]]) { await edit(p, 'D.staff.push({ ...D.staff[0], id: "o" + a, role: "owner" }); D.staff[0].role = a', role); await p.reload(); await p.waitForSelector('nav'); assert.equal(await p.locator('.nav a[href="#/trial"]').count(), n, role); }
});
});
