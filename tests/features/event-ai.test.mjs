// Claude in the event builder: a pretend Claude, so nothing is sent anywhere and nothing costs anything.
// Run: node --test tests/features/event-ai.test.mjs   (needs Node 22.18 or later, which reads the .ts file as it is)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
import { eventChange, eventDraft, eventPack, stale, tidy, wrong, PARTS } from '../../supabase/functions/ai/events.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
const F = { text: 'Circus Camp\nMembers pay $70 a day', days: ['2027-01-11', '2027-01-12', '2027-01-13'], start: '09:00', end: '15:00', fee: 80, ages: '5 to 12', link: 'https://hub.test/e/?s=circus' };
const A = { name: 'Circus Camp', kind_label: 'Holiday camp', days: F.days, start: '09:00', end: '15:00', fee: 80, ages: '5 to 12', link: F.link, members: 'Members pay $70 a day', themes: {}, day_notes: {} };
const claude = (...answers) => { const asked = [], ask = async (system, user, schema, max) => { asked.push({ system, user, schema, max }); const x = answers.shift(); if (x instanceof Error) throw x; return x; }; return { ask, asked }; };
const PACK = Object.fromEntries(Object.keys(PARTS).map(k => [k, k === 'sms_friend' ? 'Hi {parent}, a friend can book here: {link} Ascendance' : k.startsWith('sms_') ? 'Hi {parent}, see {students} at 9am. Ascendance' : 'Three days of circus.']));

test('a price, time, date, age, link or offer that was never given is caught', () => {
  for (const t of ['$80 a day, or $70 for members', 'Monday 11 January, 9am to 3pm', '9 to 3pm, ages 5 to 12', '11 to 13 January', 'Tuesday is acro day. Book: ' + F.link, 'Feel free to call us']) assert.deepEqual(wrong('post_1', t, F), [], t);
  for (const [t, re] of [['Only $75 a day', /\$75/], ['65 dollars', /\$65/], ['Starts 8.30am', /8:30/], ['8 to 3pm', /8 isn't/], ['Come on 14 January', /14 January/], ['See you January 20', /20 January/], ['Join us on Saturday', /Saturday/], ['For ages 3 to 12', /age 3/], ['20% off', /20%/], ['Early bird places', /early bird/i], ['Selling fast', /selling fast/i], ['Free entry for siblings', /free/], ['Book at https://other.test/x', /link/], ['Call 0400 111 222', /phone/], ['Hi {parent}', /\{parent\}/], ['Fun 🎪', /emoji/]]) assert.match(wrong('post_1', t, F).join(), re, t);
  assert.match(wrong('sms_day', 'Hi {password}', F).join(), /password/); assert.match(wrong('sms_day', 'x'.repeat(301), F).join(), /301/); assert.match(wrong('sms_friend', 'Hi {parent}, tell a friend', F).join(), /\{link\}/); assert.match(wrong('about', 'It is $80', { ...F, fee: null, text: '' }).join(), /\$80/);
});
test('writing that sounds like an ad gets a second go, and dashes go', () => {
  assert.ok(stale('An unforgettable, action-packed journey!').length >= 3); assert.deepEqual(stale('Children try the silks and learn a short routine.'), []); assert.equal(tidy('Circus — with silks, 9am–3pm'), 'Circus, with silks, 9am to 3pm');
});
test('every word for an event: a wrong price is sent back once, and left out if it is still wrong', async () => {
  const c = claude({ ...PACK, about: 'Just $60 a day.', post_1: 'Starts at 7am.' }, { about: 'It is $80 a day.', post_1: 'Starts at 6am.' }), r = await eventPack(c.ask, A);
  assert.equal(c.asked.length, 2); assert.match(c.asked[1].user, /\$60 isn't a price/); assert.deepEqual(Object.keys(c.asked[1].schema.properties), ['about', 'post_1'], 'only the wrong ones are asked again');
  assert.equal(r.pack.about, 'It is $80 a day.'); assert.deepEqual(r.skipped, ['post_1']); assert.equal(r.pack.social.length, 2); assert.equal(r.pack.email.subject, 'Three days of circus.'); assert.ok(r.pack.sms_day);
  const d = claude({ ...PACK, about: 'Just $60 a day.' }, new Error('busy')), q = await eventPack(d.ask, A); assert.deepEqual(q.skipped, ['about']); assert.ok(!('about' in q.pack) && q.pack.tagline, 'the good ones are kept when the second go fails');
  const n = claude(PACK); await eventPack(n.ask, { ...A, fee: null, members: '' }); assert.match(n.asked[0].user, /don't mention price/); assert.doesNotMatch(n.asked[0].user, /\$/);
});
test('asking for a change: only pieces that were there and really changed come back', async () => {
  const now = { tagline: 'Three days of circus', about: 'Come along.' }, c = claude({ changes: [{ piece: 'about', text: 'Children finish with a show.' }, { piece: 'tagline', text: 'Three days of circus' }, { piece: 'sms_day', text: 'x' }], note: '' }), r = await eventChange(c.ask, A, now, 'say there is a show');
  assert.deepEqual(r, { changes: { about: 'Children finish with a show.' }, skipped: [], note: '' });
  assert.deepEqual((await eventChange(claude({ changes: [{ piece: 'about', text: 'Lunch is $9.' }], note: '' }).ask, A, now, 'say lunch is $9')).changes, { about: 'Lunch is $9.' }, 'a price staff typed is fine'); await assert.rejects(() => eventChange(c.ask, A, now, ' '), /Say what/);
});
const ANS = { kind: 'camp', name: 'Circus Camp', days: ['2027-01-13', '2027-01-11', '2027-01-12', '2027-02-31', '2020-01-01', '2027-01-11'], themes: [{ day: '2027-01-11', name: 'Aerials day', what: 'Silks and hoop.' }, { day: '2027-01-12', name: 'Acro day', what: 'Only $5 extra.' }, { day: '2027-06-01', name: 'Stray', what: '' }], start: '09:00', end: '15:00', ages: '5 to 12', venue: null, cap: null, fee: 80, online: true, members: '', includes: ['Aerials', 'Lunch for $12'], bring: 'Lunch', about: 'Three days of circus.', notes: '', guessed: ['name'], questions: ['a', 'b', 'c', 'd'] };
const ask = (o = {}, b = {}) => { const c = claude({ ...ANS, ...o }); return eventDraft(c.ask, { text: '3 day circus camp, 9 to 3, $80 a day', today: '2026-12-31', ...b }).then(r => ({ ...r, asked: c.asked })); };
test('a typed description becomes the form, and nothing it was not told gets through', async () => {
  const r = await ask(); assert.deepEqual(r.a.days, F.days, 'real days, once each, in order, none in the past'); assert.deepEqual(r.a.themes, { '2027-01-11': 'Aerials day', '2027-01-12': 'Acro day' }); assert.deepEqual(r.a.day_notes, { '2027-01-11': 'Silks and hoop.' }); assert.equal(r.a.includes, 'Aerials');
  assert.equal(r.a.fee, 80); assert.deepEqual(r.guessed.sort(), ['cap', 'name']); assert.equal(r.questions.length, 3); assert.match(r.asked[0].user, /Today is Thursday 31 December 2026/); assert.match(r.asked[0].user, /count weeks from: 2027-01-04 2027-01-11/);
  const p = await ask({ fee: 95 }); assert.ok(!('fee' in p.a), 'a made up price is dropped'); assert.ok(p.guessed.includes('fee'));
  const l = await ask({ fee: 75 }, { past: [{ name: 'Last camp', fee: 75 }] }); assert.equal(l.a.fee, 75); assert.ok(l.guessed.includes('fee'), 'last time\'s price is used, and marked');
  const h = await ask({}, { see: false }); assert.ok(!('fee' in h.a)); assert.ok(!h.guessed.includes('fee')); assert.equal(h.a.members, '');
  const t = await ask({ start: '15:00', end: '09:00', kind: 'heist', cap: -4 }); assert.ok(!('start' in t.a) && !('cap' in t.a)); assert.equal(t.a.kind, 'other'); await assert.rejects(() => ask({}, { text: ' ' }), /Write a line/);
});

// ---- the screens
let web, b; before(async () => { web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
const page = async (path, o = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 900 }, ...o }), p = await c.newPage(); p.errs = []; p.on('pageerror', x => p.errs.push(x.message)); p.on('dialog', d => d.accept()); await p.goto(web.url + path); return p; };
const done = async p => { assert.deepEqual(p.errs, []); await p.context().close(); }, db = p => p.evaluate(() => JSON.parse(localStorage[Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo'))])), fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
test('describe it, check what was guessed, undo, change it, create it', async () => {
  const p = await page('/?demo=1#/build'); await p.click('[data-act=evb-ask]'); assert.equal(await p.locator('.evb-pick').count(), 9, 'an empty box does nothing');
  await p.fill('#evbSay', '3 day circus camp'); await p.click('[data-act=evb-ask]'); await p.waitForSelector('.evb-tell dl'); assert.match(await p.innerText('.evb-tell'), /sample answer/); assert.match(await p.innerText('.evb-tell dl'), /Days[\s\S]*Places\s*24/); assert.equal(await p.inputValue('[name=name]'), 'Circus Camp'); assert.match(await p.innerText('.evb-say'), /^3 days/);
  await p.click('[data-act=evb-undo]'); assert.equal(await p.inputValue('#evbSay'), '3 day circus camp'); await p.click('[data-act=evb-ask]'); await p.waitForSelector('.evb-tell dl'); await p.fill('[name=cap]', '18'); await p.click('.evb-cal .d.on >> nth=0'); assert.doesNotMatch(await p.innerText('.evb-tell dl'), /Places/, 'checked once it is changed'); await p.click('.evb-tell + section [name=name]'); assert.equal((await db(p)).events.filter(e => e.name === 'Circus Camp').length, 0, 'nothing is saved yet');
  await p.click('#evbSave'); await p.waitForSelector('.ev-hd'); const D = await db(p), e = D.events.find(x => x.name === 'Circus Camp'); assert.equal(D.event_groups.filter(g => g.event_id === e.id).length, 2); assert.equal(Object.keys(e.details.day_notes).length, 2); assert.equal(D.event_groups.find(g => g.event_id === e.id).capacity, 18);
  await p.goto(web.url + `/e/?demo=1&s=${e.slug}&p=${e.preview_token}`); await p.waitForSelector('#f'); assert.match(await p.innerText('#ss'), /Show day[\s\S]*show for parents/); await done(p);
});
test('themes on their own, and the about', async () => {
  const p = await page('/?demo=1#/build'); await p.click('.evb-pick[data-v=camp]'); await p.fill('[name=name]', 'My Camp'); await p.click('#evbNextM'); await p.click('.evb-cal .wk >> nth=1'); await p.click('.evb-themes summary'); await p.click('[data-act=evb-ideas]'); await p.waitForFunction(() => [...document.querySelectorAll('[data-evb-t]')].every(x => x.value)); assert.equal(await p.inputValue('[name=name]'), 'My Camp', 'only the themes change'); await p.click('[data-act=evb-write]'); await p.waitForFunction(() => document.querySelector('[name=about]').value); await done(p);
});
test('ask for a change, keep some of it, and only those are saved', async () => {
  const p = await page('/?demo=1#/build'); await p.fill('#evbSay', 'camp'); await p.click('[data-act=evb-ask]'); await p.waitForSelector('.evb-tell dl'); await p.click('#evbSave'); await p.waitForSelector('.ev-hd'); await p.click('.tabs [data-v=promo]'); await p.click('[data-act=evp-part][data-v=texts]'); await p.waitForSelector('[data-form=evp-ask]');
  const look = async () => { const D = await db(p), e = D.events.find(x => x.name === 'Circus Camp'), w = D.workflows.find(x => x.event_id === e.id); return { d: e.details, t: Object.fromEntries(D.automations.filter(x => x.workflow === w.id).map(x => [x.name, x.body])), j: D.mail_jobs.find(x => x.id === e.details.mail_job) }; }, was = await look();
  await p.fill('#evpWant', 'shorter'); await p.check('[name=all]'); await p.click('[data-form=evp-ask] .btn'); await p.waitForSelector('.evp-keep'); assert.ok(await p.locator('.evp-keep section').count() > 5); await fits(p);
  for (const x of await p.locator('.evp-keep section input[type=checkbox]').all()) if (!['k_about', 'k_sms_day'].includes(await x.getAttribute('name'))) await x.uncheck(); await p.fill('[name=t_about]', 'My own words.'); await p.fill('[name=t_sms_day]', 'Hi {parent}, see you tomorrow. Ascendance'); await p.click('.evp-keep .btn.pri'); await p.waitForSelector('.evp-keep', { state: 'detached' });
  const now = await look(); assert.deepEqual(now.d, { ...was.d, about: 'My own words.' }); assert.deepEqual(now.t, { ...was.t, 'The day before': 'Hi {parent}, see you tomorrow. Ascendance' }); assert.deepEqual(now.j, was.j);
  await p.click('[data-act=evp-part][data-v=email]'); await p.fill('#evpWant', 'shorter'); await p.click('[data-form=evp-ask] .btn'); await p.waitForSelector('.evp-keep'); await p.fill('[name=t_email_body]', 'Come along.'); await p.click('.evp-keep .btn.pri'); await p.waitForSelector('.evp-keep', { state: 'detached' }); const j = (await look()).j; assert.equal(j.design.body, 'Come along.'); assert.ok(j.html.includes('Come along.')); await done(p);
});
test('on a phone, and without the Claude permission', async () => {
  const p = await page('/?demo=1#/build', { viewport: { width: 360, height: 740 } }); await p.waitForSelector('#evbSay'); await fits(p); await p.fill('#evbSay', 'camp'); await p.click('[data-act=evb-ask]'); await p.waitForSelector('.evb-tell dl'); await p.click('.evb-tell ~ section >> nth=0'); await fits(p); await done(p);
  const src = (await import('node:fs')).readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8'), body = src.replace(/const evbAI = \(\) => .*/, 'const evbAI = () => false;'); assert.notEqual(body, src);
  const q = await page('/'); await q.route(/\/a\/app\.[^/]*js/, r => r.fulfill({ contentType: 'text/javascript', body })); await q.goto(web.url + '/?demo=1#/build'); await q.waitForSelector('.evb-pick'); assert.equal(await q.locator('#evbSay').count(), 0); await q.click('.evb-pick[data-v=camp]'); assert.doesNotMatch(await q.innerText('#main'), /Claude|for me/); await q.context().close();
});
