// The hub switcher: staff choose admin, instructor or member, and only see the ones their permissions open. On the demo hub, made-up people.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let b, web; before(async () => { web = await serve({ ask: true }); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
const KEY = `Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo'))`;
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
/** A new tab, signed in as this role. change: more to do to the sample data. */
const open = async (role, access, { hash = '', width = 1280, change = '' } = {}) => {
  const c = await b.newContext({ viewport: { width, height: 800 } }), first = await c.newPage(); await first.goto(web.url + '/?demo=1#/families'); await first.waitForSelector('.side');
  await first.evaluate(([role, access, change, KEY]) => { const k = (0, eval)(KEY), D = JSON.parse(localStorage.getItem(k)), me = D.staff.find(x => x.role === 'owner'); D.staff.push({ ...me, id: 'other', name: 'Other Owner', email: 'o@example.com', mobile: null }); me.role = role; if (access) D.settings = D.settings.filter(x => x.key !== 'access').concat({ key: 'access', value: access }); new Function('D', 'me', change)(D, me); localStorage.setItem(k, JSON.stringify(D)); }, [role, access, change, KEY]);
  await first.close(); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(web.url + '/?demo=1' + hash); await p.waitForSelector('nav'); return p; };
const choices = p => p.locator('.hubs [data-h]').evaluateAll(l => l.map(x => x.dataset.h)), menu = p => p.locator('.side .nav a[href^="#/"]').evaluateAll(l => l.map(x => x.getAttribute('href').slice(2))), at = p => p.evaluate(() => location.hash);
const done = async p => { assert.deepEqual(p.errs, []); await p.context().close(); };

test('each role is offered only the hubs its permissions open', async () => {
  for (const [role, access, want] of [['owner', null, ['admin', 'instructor', 'member']], ['admin', null, ['admin', 'instructor', 'member']], ['desk', null, ['admin', 'instructor', 'member']], ['teacher', null, ['instructor', 'member']],
    ['teacher', { 'mail.drafts': { teacher: 'read' } }, ['admin', 'instructor', 'member']], ['desk', { 'families.app': { desk: 'none' } }, ['admin', 'instructor']],
    ['desk', { 'learn.lessons': { desk: 'none' }, 'timetable.roll': { desk: 'none' }, 'progress.stars': { desk: 'none' } }, ['admin', 'member']]]) {
    const p = await open(role, access); assert.deepEqual(await choices(p), want, role + JSON.stringify(access)); await done(p); }
});
test('only one hub: no question and no switch', async () => { const p = await open('teacher', { 'families.app': { teacher: 'none' } }); await p.waitForSelector('.side'); assert.equal(await at(p), '#/today'); assert.equal(await p.locator('.hub-sw').count(), 0); await done(p); });
test('choose, refresh without being asked again, then switch; a new tab asks', async () => {
  const p = await open('owner'); await shot(p, 'hubs-wide'); await p.click('[data-h=instructor]'); await p.waitForSelector('.side'); assert.equal(await at(p), '#/today'); assert.match(await p.locator('#main').innerText(), /Report an incident/);
  const m = await menu(p); for (const x of ['inbox', 'passes', 'dashboard', 'settings', 'mail']) assert.ok(!m.includes(x), x); for (const x of ['today', 'timetable', 'progress', 'learn']) assert.ok(m.includes(x), x);
  await shot(p, 'instructor-wide'); await p.reload(); await p.waitForSelector('.side'); assert.match(await p.locator('.side .hub-sw').innerText(), /Instructor/);
  await p.click('.side .hub-sw'); await p.click('[data-h=admin]'); await p.waitForSelector('.side'); assert.ok((await menu(p)).includes('settings')); await shot(p, 'admin-wide');
  const q = await p.context().newPage(); await q.goto(web.url + '/?demo=1#/today'); await q.waitForSelector('.hubs'); await done(p);
});
test('a link to one screen skips the question, and an admin screen opens the admin hub', async () => {
  const p = await open('owner', null, { hash: '#/inbox' }); await p.waitForSelector('.side'); assert.equal(await at(p), '#/inbox');
  await p.click('.side .hub-sw'); await p.click('[data-h=instructor]'); await p.waitForSelector('.side'); await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForSelector('.side a.on[href="#/settings"]'); assert.match(await p.locator('.side .hub-sw').innerText(), /Admin/); await done(p);
});
test('a teacher can\'t get into the admin hub by typing it', async () => {
  const p = await open('teacher'); await p.evaluate(() => sessionStorage.setItem('hub', 'admin')); await p.goto(web.url + '/?demo=1#/settings'); await p.reload(); await p.waitForSelector('.side'); assert.match(await p.locator('#main').innerText(), /permissions don't include/); assert.match(await p.locator('.side .hub-sw').innerText(), /Instructor/); assert.ok(!(await menu(p)).includes('settings')); await done(p);
});
test('member hub: your own family first, find another, see their app, and come back', async () => {
  const p = await open('owner', null, { width: 390, change: `D.families[0].mobile = '0400 111 222'; me.mobile = '+61 400 111 222'; D.families[1].parent_first = 'Zadie'; D.families[1].parent_last = 'Quill'; D.families[1].status = 'active'` }); await shot(p, 'hubs-phone');
  await p.click('[data-h=member]'); await p.waitForSelector('#hubQ'); assert.match(await p.locator('.hubs').innerText(), /Your family/); assert.equal(await p.locator('.hubs-go').count(), 1);
  await p.click('#hubQ'); await p.keyboard.type('zadie q'); assert.equal(await p.inputValue('#hubQ'), 'zadie q'); await shot(p, 'member-phone'); await p.click('.hubs-go:has-text("Zadie Quill")');
  await p.waitForSelector('.staff-bar'); await p.waitForSelector('.ph-hero'); assert.match(await p.locator('.staff-bar').innerText(), /Changes here are real/); await shot(p, 'member-app-phone');
  assert.equal(await p.evaluate(() => localStorage.getItem('ada_parent_t_demo')), null, 'the device does not remember a family staff looked at'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.click('.staff-bar a'); await p.waitForSelector('.hubs [data-h=admin]'); await done(p);
});
test('member hub is closed without the parent app permission', async () => { const p = await open('desk', { 'families.app': { desk: 'none' } }, { hash: '#/member' }); await p.waitForSelector('.side'); assert.match(await p.locator('#main').innerText(), /permissions don't include/); await done(p); });
test('a parent\'s own link has no staff bar, and is still remembered', async () => {
  const p = await open('owner'), t = await p.evaluate(K => JSON.parse(localStorage.getItem((0, eval)(K))).families[0].portal_token, KEY); await p.goto(web.url + '/me/?demo=1&t=' + t); await p.waitForSelector('.ph-hero'); assert.equal(await p.locator('.staff-bar').count(), 0); assert.equal(await p.evaluate(() => localStorage.getItem('ada_parent_t_demo')), t); await done(p);
});
test('on a small phone the switch is in the top bar, and Back leaves the choice behind', async () => {
  const p = await open('owner', null, { width: 360 }); await p.click('[data-h=instructor]'); await p.waitForSelector('.topbar .hub-sw'); assert.ok(await p.locator('.topbar .hub-sw').isVisible()); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot(p, 'instructor-phone');
  await p.click('.nav a[href="#/progress"]'); await p.waitForSelector('.nav a.on[href="#/progress"]'); await p.goBack(); await p.waitForFunction(() => location.hash === '#/today'); await done(p);
});
test('the admin menu folds by heading, adds up what is waiting, and remembers; the group you are in stays open', async () => {
  const p = await open('owner', null, { hash: '#/inbox' }), hd = g => p.locator(`.side .nav-hd[data-g="${g}"]`), link = k => p.locator(`.side .nav a[href="#/${k}"]`); await p.waitForSelector('.side');
  assert.equal(await hd('Studio').getAttribute('aria-expanded'), 'false'); assert.equal(await link('shop').isVisible(), false); assert.ok(await link('families').isVisible()); assert.ok(await link('settings').isVisible()); assert.match(await hd('Studio').innerText(), /\d/);
  await hd('Studio').focus(); await p.keyboard.press('Enter'); assert.ok(await link('shop').isVisible()); assert.equal(await p.evaluate(() => document.activeElement.dataset.g), 'Studio', 'the keyboard stays on the heading'); await p.reload(); await p.waitForSelector('.side'); assert.ok(await link('shop').isVisible());
  await hd('Studio').click(); assert.equal(await link('shop').isVisible(), false); await p.evaluate(() => { location.hash = '#/shop'; }); await p.waitForSelector('.nav a.on[href="#/shop"]'); assert.ok(await link('shop').isVisible());
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('.nav .more'); assert.deepEqual(await p.locator('.more-h').allInnerTexts(), ['Students', 'New families', 'Events', 'Messages', 'Studio']); assert.ok(await p.locator('.sheet a[href="#/settings"]').count()); await done(p);
});
