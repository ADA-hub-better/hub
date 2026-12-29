// The back button at phone size, in the demo with made-up people. Run: npm run test:back
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let b, web; before(async () => { web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
const at = p => p.evaluate(() => location.pathname + location.hash), wait = (p, ms = 350) => p.waitForTimeout(ms);
const back = async p => { await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(p); }, fwd = async p => { await p.goForward({ waitUntil: 'commit' }).catch(() => {}); await wait(p); };
const link = async (p, h) => { await p.evaluate(h => { const a = document.createElement('a'); a.href = h; document.querySelector('#main').append(a); a.click(); }, h); await wait(p); };
const press = (p, act, d = {}) => p.evaluate(([act, d]) => { const x = document.createElement('button'); x.dataset.act = act; Object.assign(x.dataset, d); document.querySelector('#app').append(x); x.click(); }, [act, d]);
const demo = p => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ascendance-hub-demo')))));
/** A phone that was on another page first, so leaving the hub is noticed. */
const phone = (name, start, fn, prep) => it(name, async () => {
  const c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(), errs = []; p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message)); p.asks = []; p.on('dialog', d => { p.asks.push(d.type()); d.accept().catch(() => {}); });
  try {
    if (prep) await prep(p, c);
    await p.goto(web.url + '/spot/'); if (typeof start === 'function') start = await start(p); await p.goto(web.url + start); await wait(p, 900); await fn(p, c); assert.deepEqual(errs, []);
  } finally { await c.close(); }
});
const parent = h => async p => { await p.goto(web.url + '/?demo=1#/today'); await p.waitForSelector('nav'); const D = await demo(p), s = D.students.find(x => x.status === 'active'), t = D.families.find(f => f.id === s.family_id).portal_token; await p.goto(web.url + '/spot/'); return `/me/?demo=1&t=${t}${h}`; };

describe('back button', { concurrency: 4 }, () => {
// ---- staff hub
phone('one press is one screen, and forward works', '/?demo=1#/today', async p => { for (const h of ['#/families', '#/passes', '#/timetable']) await link(p, h); await back(p); assert.equal(await at(p), '/#/passes'); await fwd(p); assert.equal(await at(p), '/#/timetable'); });
phone('a link straight to a family: back goes to Families, then Today', async p => { await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); const id = (await demo(p)).families[0].id; await p.goto(web.url + '/spot/'); return '/?demo=1#/family/' + id; },
  async p => { await back(p); assert.equal(await at(p), '/#/families'); await back(p); assert.equal(await at(p), '/#/today'); });
phone('the on-screen Back button works after a direct link and a refresh', '/?demo=1#/families', async p => { const h = await p.locator('a[href^="#/family/"]').first().getAttribute('href'); await p.goto(web.url + '/spot/'); await p.goto(web.url + '/?demo=1' + h); await wait(p, 900); await p.reload(); await wait(p, 900); await p.locator('[data-act=nav-back]').click(); await wait(p); assert.equal(await at(p), '/#/families'); });
phone('back closes a pop-up, the menu and the search before leaving the screen', '/?demo=1#/today', async p => {
  await link(p, '#/families');
  for (const [act, sel] of [['family-new', '#modal'], ['more-open', '#modal'], ['qs-open', '#qs']]) { await press(p, act); await wait(p); assert.equal(await p.locator(sel).count(), 1, act); await back(p); assert.equal(await p.locator(sel).count(), 0, act); assert.equal(await at(p), '/#/families', act); }
  await back(p); assert.equal(await at(p), '/#/today');
});
phone('a pop-up closed with its x leaves no extra step', '/?demo=1#/today', async p => { await link(p, '#/families'); await press(p, 'family-new'); await wait(p); await p.locator('#modal .x').click(); await wait(p); await back(p); assert.equal(await at(p), '/#/today'); });
phone('a screen opened from the menu or the search leaves no extra step', '/?demo=1#/today', async p => { await link(p, '#/families'); await press(p, 'more-open'); await wait(p); await p.locator('#modal a[href="#/events"]').click(); await wait(p, 500); assert.equal(await at(p), '/#/events'); await back(p); assert.equal(await at(p), '/#/families'); });
phone('a half-filled form comes back as it was', '/?demo=1#/today', async p => {
  await link(p, '#/families'); await p.locator('#main [data-act=family-new]').click(); const i = p.locator('#modal [data-form] input:not([type=hidden])').first(); await i.fill('Half filled'); await back(p);
  assert.equal(await p.locator('#modal').count(), 0); await p.locator('.toast [data-act=kept-open]').click(); await wait(p); assert.equal(await i.inputValue(), 'Half filled');
  await back(p); await p.locator('#main [data-act=family-new]').click(); await wait(p); assert.equal(await i.inputValue(), 'Half filled');
});
phone('leaving the page warns only when something typed would be lost', '/?demo=1#/families', async p => { await p.locator('#main').click({ position: { x: 5, y: 5 } }); await p.reload(); await wait(p, 900); assert.deepEqual(p.asks, []); await p.locator('#main [data-act=family-new]').click(); await p.locator('#modal [data-form] input:not([type=hidden])').first().pressSequentially('Jo'); await p.reload(); assert.deepEqual(p.asks, ['beforeunload']); });
phone('back while a form is saving does not offer to send it again', '/?demo=1#/families', async p => {
  const n = (await demo(p)).families.length; await p.evaluate(() => { const o = DB.insert; DB.insert = async (...a) => { await new Promise(r => setTimeout(r, 900)); return o.apply(DB, a); }; });
  await p.locator('#main [data-act=family-new]').click(); for (const x of await p.locator('#modal [required]').all()) if (await x.evaluate(e => e.tagName) === 'INPUT') await x.fill(await x.getAttribute('type') === 'date' ? '2018-01-01' : await x.getAttribute('type') === 'email' ? 'a@example.com' : 'Test');
  await p.locator('#modal [data-form] button:not([type=button])').last().click(); await back(p); assert.equal(await p.locator('.toast [data-act=kept-open]').count(), 0); await wait(p, 2500); assert.equal((await demo(p)).families.length, n + 1);
});
phone('lists keep their place, search and filter', '/?demo=1#/families', async p => {
  await p.locator('[data-act=fam-tab][data-v=everyone]').click(); await p.locator('#famQ').fill('a'); await wait(p); const l = p.locator('a[href^="#/family/"]'), n = await l.count(); await p.evaluate(() => scrollTo(0, 640)); await l.nth(12).evaluate(a => a.click()); await wait(p);
  assert.equal(await p.evaluate(() => scrollY), 0, 'a new screen starts at the top'); await back(p); assert.equal(await p.evaluate(() => scrollY), 640); assert.equal(await l.count(), n); assert.equal(await p.locator('#famQ').inputValue(), 'a');
});
for (const [what, h, up] of [['family', '#/family/nope', '#/families'], ['class', '#/class/nope/2026-12-22', '#/timetable'], ['event', '#/events/nope', '#/events'], ['email', '#/mail/nope', '#/mail'], ['event pack', '#/eventpack/nope', '#/events']])
  phone(`a deleted ${what} says so and offers the way on`, '/?demo=1' + h, async p => { assert.match(await p.innerText('#main'), /not found/i); await p.locator(`#main a.pri[href="${up}"]`).click(); await wait(p); assert.equal(await at(p), '/' + up); });
phone('changing the date on a class is not a new step', '/?demo=1#/timetable', async p => { const id = (await demo(p)).classes.find(c => c.active).id; await link(p, `#/class/${id}`); for (let i = 0; i < 3; i++) { await p.locator('a[data-swap]').last().click(); await wait(p, 200); } await back(p); assert.equal(await at(p), '/#/timetable'); });
phone('the timetable moves a week at a time, opens a class on that date, and keeps the week on the way back', '/?demo=1#/timetable', async p => {
  const week = () => p.innerText('.tt-nav .b'), first = await week(), next = p.locator('.tt-nav button[aria-label="Week after"]'); await next.click(); await wait(p, 200); await next.click(); await wait(p, 200); const later = await week(); assert.notEqual(later, first);
  const card = p.locator('.tt .day.pick .cls').first(), d = await card.getAttribute('data-d'); await card.click(); await wait(p); assert.ok((await at(p)).endsWith('/' + d), d); assert.equal(await p.evaluate(d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n) > new Date(Date.now() + 6 * 864e5); }, d), true, 'more than a week ahead');
  await back(p); assert.equal(await at(p), '/#/timetable'); assert.equal(await week(), later); await p.locator('.tt-nav button:has-text("This week")').click(); await wait(p, 200); assert.equal(await week(), first); });
phone('back in the event builder goes to the step before with the answers kept', '/?demo=1#/today', async p => {
  await link(p, '#/events'); await press(p, 'evb-open'); await wait(p); await p.locator('[data-act=evb-kind]').first().click(); await wait(p); const step = () => p.innerText('#main .head'); assert.match(await step(), /Step 2/);
  await back(p); assert.match(await step(), /Step 1/); assert.equal(await p.locator('.evb-pick.on').count(), 1); await fwd(p); assert.match(await step(), /Step 2/); await back(p); await back(p); assert.equal(await at(p), '/#/events');
});
phone('check-in stays locked: back, refresh and opening the installed app again', '/?demo=1#/today', async (p, c) => {
  await link(p, '#/kiosk'); await back(p); assert.equal(await at(p), '/#/kiosk'); await p.reload(); await wait(p, 900); assert.equal(await at(p), '/#/kiosk');
  const q = await c.newPage(); await q.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); }); await q.goto(web.url + '/?demo=1#/today'); await wait(q, 900); assert.equal(await at(q), '/#/kiosk', 'the installed app');
  const r = await c.newPage(); await r.goto(web.url + '/?demo=1#/today'); await wait(r, 900); assert.equal(await at(r), '/#/today', 'an ordinary tab on the same computer');
  q.on('dialog', d => d.accept()); await q.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'kiosk-exit'; document.querySelector('#app').append(x); x.click(); }); await wait(q); assert.equal(await at(q), '/#/today'); await q.reload(); await wait(q, 900); assert.equal(await at(q), '/#/today');
});
phone('after signing out, back shows the sign-in and no family details', '/?demo=1#/families', async p => {
  await link(p, '#/passes'); assert.ok(await p.locator('nav').count()); await press(p, 'signout'); await wait(p, 900);
  for (let i = 0; i < 2; i++) { assert.match(await p.innerText('body'), /sign in/i); assert.equal(await p.locator('a[href^="#/family/"], nav').count(), 0); await back(p); }
}, async p => p.route(/\/a\/db\./, async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: await x.text() + `;DB.demo=false;DB.auth.session=async()=>sessionStorage.out?null:{user:{email:'a@example.com'}};DB.auth.out=async()=>{sessionStorage.out='1'};` }); }));

// ---- parent app
phone('parents: a tab goes back to Home, one step', parent(''), async p => { for (const t of ['classes', 'more']) { await p.locator(`.ptabs [data-t=${t}]`).click(); await wait(p); } assert.equal(await at(p), '/me/#more'); await back(p); assert.equal(await at(p), '/me/#home'); await fwd(p); assert.equal(await at(p), '/me/#more'); await p.locator('.ptabs [data-t=home]').click(); await wait(p); await back(p); assert.equal(await at(p), '/spot/'); });
phone('parents: a link to a tab goes back to Home', parent('#more'), async p => { await back(p); assert.equal(await at(p), '/me/#home'); });
phone('parents: back closes a form, and what they typed is kept', parent('#more'), async p => {
  const open = () => p.locator('[data-act=req-hold]:visible').first().click(), ta = p.locator('#reqF textarea'); await open(); await ta.fill('Broken wrist'); await back(p); assert.equal(await ta.count(), 0); assert.equal(await at(p), '/me/#more'); await open(); assert.equal(await ta.inputValue(), 'Broken wrist');
  await p.locator('#reqF button.pri').click(); await wait(p, 700); await open(); assert.equal(await ta.inputValue(), '', 'sent: starts fresh');
});
phone('parents: a request whose answer was lost is saved once', parent('#more'), async p => {
  await p.evaluate(() => { const o = DB.rpc; let n = 0; DB.rpc = async (f, a) => { const r = await o.call(DB, f, a); if (f === 'portal_request' && !n++) throw new Error('No signal'); return r; }; });
  const count = async () => (await demo(p)).tasks.filter(t => /needs a break/.test(t.title)).length, n = await count(); await p.locator('[data-act=req-hold]:visible').first().click(); await p.fill('#reqF textarea', 'Broken wrist'); await p.click('#reqF button.pri'); await wait(p); await p.click('#reqF button.pri'); await wait(p, 700); assert.equal(await count(), n + 1);
});
phone('parents: the game closes back to the tab it came from', parent(''), async p => {
  await p.locator('.ptabs [data-t=kids]').click(); await p.locator('.ptabs [data-act=play]').click(); await wait(p, 600); assert.equal(await p.locator('.ss').count(), 1); await back(p); assert.equal(await p.locator('.ss').count(), 0); assert.equal(await at(p), '/me/#kids');
  await p.locator('.ptabs [data-act=play]').click(); await wait(p, 600); await p.locator('[data-ss=close]').first().click(); await wait(p); assert.equal(await at(p), '/me/#kids'); await back(p); assert.equal(await at(p), '/me/#home');
});
phone('parents: back mid-dance pauses, then goes to the map, then out', parent(''), async p => {
  await p.locator('.ptabs [data-act=play]').click(); await wait(p, 700); await p.locator('[data-ss=play]:not([data-why])').first().click(); await wait(p); await p.locator('[data-p=go]').click(); await wait(p, 600);
  await back(p); assert.match(await p.innerText('.ss-play'), /Paused/); await back(p); assert.equal(await p.locator('.ss-play').count(), 0); assert.equal(await p.locator('.ss').count(), 1); await back(p); assert.equal(await p.locator('.ss').count(), 0); assert.equal(await at(p), '/me/#home');
});

// ---- website pages
phone('class pass: leaving and coming back keeps every answer; sent once', '/book/?demo=1', async p => {
  const go = async () => { await p.fill('[name=child_first]', 'Mia'); await p.selectOption('#yr', { index: 5 }); await p.fill('[name=medical]', 'Nuts'); await p.fill('[name=parent_first]', 'Jo'); await p.fill('[name=mobile]', '0400000001'); await p.check('[name=consent]'); };
  await go(); await p.selectOption('#cls', { index: 2 }); const c = await p.inputValue('#cls'); await wait(p); await p.goto(web.url + '/spot/'); await back(p); await wait(p, 700);
  assert.deepEqual([await p.inputValue('[name=child_first]'), await p.inputValue('[name=medical]'), await p.inputValue('#cls')], ['Mia', 'Nuts', c]);
  await p.check('[name=consent]'); await p.click('button.pri'); await p.waitForSelector('.done'); await p.reload(); await wait(p, 700); assert.equal(await p.inputValue('[name=child_first]'), '', 'sent: starts empty'); await go(); await p.selectOption('#cls', c); await p.click('button.pri'); await p.waitForSelector('.done');
  await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); assert.equal((await demo(p)).pass_requests.filter(r => r.mobile === '0400000001').length, 1);
});
const event = p => p.route(/\/a\/pub\./, async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: await x.text() + `;{const o=DB.rpc;DB.rpc=async(n,a)=>n==='event_public'?{id:'e',name:'Test Camp',kind:'camp',date:'2027-01-20',live:true,pay:false,details:{},studio:{},sessions:[{id:'d1',name:'Day 1',date:'2027-01-20',start:'09:00',end:'15:00',fee:80,left:5}]}:o.call(DB,n,a)}` }); });
phone('events: leaving and coming back keeps both children and the days', '/e/?demo=1&s=test-camp', async p => {
  await p.locator('[name=sid]').first().check(); await p.click('#addKid'); await p.locator('[data-k=first]').nth(0).fill('Mia'); await p.locator('[data-k=first]').nth(1).fill('Leo'); await p.fill('[name=parent_first]', 'Jo'); const tot = await p.innerText('#tot');
  await p.goto(web.url + '/spot/'); await p.goto(web.url + '/e/?demo=1&s=test-camp'); await wait(p, 900); assert.equal(await p.locator('[data-k=first]').nth(1).inputValue(), 'Leo'); assert.ok(await p.locator('[name=sid]').first().isChecked()); assert.equal(await p.innerText('#tot'), tot);
}, event);
const signLink = async p => { await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav'); await p.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage[k]), h = D.holds[0]; h.status = 'sent'; h.reason = 'medical'; h.cert = 'tofollow'; D.sign_requests.push({ id: 'sr-x', token: 'z'.repeat(36), kind: 'hold', record_id: h.id, family_id: h.family_id, title: 'Hold', lines: [], terms: 'T', status: 'open' }); localStorage[k] = JSON.stringify(D); }); await p.goto(web.url + '/spot/'); return '/sign/?demo=1&t=' + 'z'.repeat(36); };
const ink = p => p.evaluate(() => { const c = document.getElementById('pad'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
phone('signing: a swipe off the page or turning the phone keeps the signature', signLink, async p => {
  await p.locator('#pad').scrollIntoViewIfNeeded(); const r = await p.locator('#pad').boundingBox(); await p.mouse.move(r.x + 30, r.y + 40); await p.mouse.down(); await p.mouse.move(r.x + 200, r.y + 120, { steps: 6 }); await p.mouse.up(); await p.check('[name=agree]'); const a = await ink(p); assert.ok(a > 100);
  await p.setViewportSize({ width: 664, height: 390 }); await wait(p); assert.ok(await ink(p) > 100, 'turned'); await p.goto(web.url + '/spot/'); await back(p); await wait(p, 700); assert.ok(await ink(p) > 100, 'back');
});
phone('signing: leaving during an upload asks first', signLink, async p => {
  assert.equal(await p.locator('#cert').count(), 1); await p.evaluate(() => { const o = DB.rpc; DB.rpc = async (f, a) => { if (f === 'sign_cert') await new Promise(r => setTimeout(r, 1500)); return o.call(DB, f, a); }; });
  await p.locator('.up').click({ position: { x: 5, y: 5 } }).catch(() => {}); await p.setInputFiles('#cert', { name: 'c.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }); await wait(p, 200); await p.reload(); assert.deepEqual(p.asks, ['beforeunload']);
});
});
