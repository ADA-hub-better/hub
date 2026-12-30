// Settings → Staff access: every button and form has its permission, each role only gets what it may use, and the switches work. Run: npm run test:features
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8');
// ---- the lists in app.js
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const L = new Function(cut('const PERMS = [', '// PERMS end') + cut('const APPROVALS = ', 'const SCREEN_NEED') + cut('const SETTINGS_TABS = ', 'const APPROVALS') + cut('const SCREEN_NEED = {', 'const canOpen') + cut('const NEED = {', '/** The permission a button') + ';return { PERMS, SCREEN_NEED, NEED, FORM_NEED, SETTINGS_TABS }')();
const BOX = new Map(L.PERMS.flatMap(([a, , xs]) => xs.map(([k, , b]) => [a + '.' + k, b])));
const names = kind => { const out = new Set(); let on = false;
  for (const l of src.split('\n')) {
    if (new RegExp(`^(const ${kind} = \\{|Object\\.assign\\(${kind}, \\{)`).test(l)) on = !/\};$/.test(l); else if (/^\}\)?;/.test(l)) on = false;
    const one = l.match(new RegExp(`^${kind}(?:\\['([\\w-]+)'\\]|\\.([\\w]+)) = `)); if (one) out.add(one[1] || one[2]);
    if (on && /^  \S/.test(l)) { const m = l.match(/^  (?:async )?'?([a-z][\w-]*)'?\(/); if (m) out.add(m[1]); for (const x of l.matchAll(/(?:^  |, )'?([a-z][\w-]*)'?: ?(?:async )?(?:\([\w, ]*\)|[a-z_]+) ?=>/g)) out.add(x[1]); } }
  return out; };
// These only open, close, filter, copy or print, or are for the owner and check that themselves
const FREE_ACT = readFileSync(new URL('./free-actions.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean), FREE_FORM = ['jterms', 'pinset', 'passprice'] /* jterms and passprice: owners only, on the screen and in the database */;
test('every button and form has a permission, or is on the list of harmless ones', () => {
  const need = m => new Set(Object.keys(m).map(k => k.split('@')[0])), A = need(L.NEED), F = need(L.FORM_NEED);
  assert.deepEqual([...names('ACT')].filter(k => !A.has(k) && !FREE_ACT.includes(k)), [], 'buttons with no permission');
  assert.deepEqual([...names('FORMS')].filter(k => !F.has(k) && !FREE_FORM.includes(k)), [], 'forms with no permission');
  assert.ok(names('ACT').size > 200 && names('FORMS').size > 35);
});
test('none of the old checks are left', () => assert.deepEqual([...src.matchAll(/(?<![\w.])(?:can|isAdmin|levelOf|accessMap)\(.{0,40}/g)].map(m => m[0]), []));
test('every permission named in the app exists, and has a switch for the level asked', () => {
  const all = [...Object.values(L.NEED), ...Object.values(L.FORM_NEED), ...Object.values(L.SCREEN_NEED), ...L.SETTINGS_TABS.map(x => x[2]), ...[...src.matchAll(/\bmay\('([^']+)'\)/g)].map(m => m[1])];
  for (const x of all.flatMap(x => x.split(/[|+]/))) { const [k, lv] = x.split(':'); assert.ok(BOX.has(k), 'unknown: ' + k); if (lv !== 'read') assert.ok(BOX.get(k).includes('w'), k + ' has no Write switch'); }
  for (const k of BOX.keys()) assert.ok(all.some(x => x.includes(k)), k + ' does nothing in the app');
});
// ---- the real screens, on the demo hub
let b, web; before(async () => { web = await serve(); b = await chromium.launch(); }); after(async () => { await b?.close(); web?.close(); });
const open = async (role, access, hash = '#/today', size = { width: 1280, height: 900 }) => {
  const p = await (await b.newContext({ viewport: size })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(web.url + '/?demo=1'); await p.waitForSelector('nav');
  await p.evaluate(({ role, access }) => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)), me = D.staff.find(x => x.role === 'owner'); D.staff.push({ ...me, id: 'other', role: 'owner', name: 'Other Owner', email: 'o@example.com' }); me.role = role; D.settings = D.settings.filter(x => x.key !== 'access').concat(access ? { key: 'access', value: access } : []); localStorage.setItem(k, JSON.stringify(D)); }, { role, access });
  await p.goto(web.url + '/?demo=1' + hash); await p.reload(); await p.waitForSelector('nav'); return p; };
const go = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(120); };
const saved = p => p.evaluate(() => (JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).settings.find(x => x.key === 'access') || {}).value);
const SCREENS = Object.keys(L.SCREEN_NEED).filter(x => !['kiosk', 'tv', 'class', 'family'].includes(x));
test('every screen opens without an error for each role, and with everything off', async () => {
  const off = Object.fromEntries([...BOX.keys()].map(k => [k, { admin: 'none' }]));
  for (const [r, a] of [['owner'], ['admin'], ['desk'], ['teacher'], ['admin', off]]) { const p = await open(r, a), fam = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).families[0].id);
    for (const s of [...SCREENS, 'family/' + fam]) { await go(p, '#/' + s); const t = await p.locator('#app').innerText(); assert.ok(!/Something went wrong|undefined|\[object/.test(t), `${r} ${s}: ${t.slice(0, 200)}`); if (a && s !== 'today') assert.match(t, /permissions don't include/, s); if (r === 'owner') assert.ok(!/permissions don't include/.test(t), s); }
    if (a) { await go(p, '#/today'); assert.equal(await p.locator('nav a:visible').count(), 1, 'only My Day is left in the menu'); }
    assert.deepEqual(p.errs, [], r); await p.context().close(); }
});
test('read only: they see it, with no way to change it', async () => {
  const p = await open('desk', { 'families.notes': { desk: 'read' }, 'families.list': { desk: 'read' }, 'families.children': { desk: 'read' } }), fam = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).families[0].id);
  await go(p, '#/family/' + fam); assert.match(await p.locator('#app').innerText(), /Notes/); assert.equal(await p.locator('[data-form=note]').count(), 0);
  for (const a of ['family-edit', 'student-edit', 'student-new']) assert.equal(await p.locator(`[data-act=${a}]:visible`).count(), 0, a);
  await p.evaluate(f => { const x = document.createElement('button'); x.dataset.act = 'family-edit'; x.dataset.id = f; document.querySelector('#app').append(x); x.click(); }, fam);
  await p.waitForTimeout(100); assert.equal(await p.locator('[data-form=family]').count(), 0, 'a hidden button still does nothing'); await p.context().close();
});
// two teachers to change, on the Staff access page
const team = async (access, size) => { const p = await open('owner', access, '#/settings', size); p.on('dialog', d => d.accept());
  await p.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff = D.staff.filter(x => x.role === 'owner'); for (const [id, name, mobile] of [['t-ann', 'Ann Alpha', '0400 000 011'], ['t-bea', 'Bea Beta', null]]) D.staff.push({ ...D.staff[0], id, name, mobile, role: 'teacher', email: id + '@example.com', user_id: null }); localStorage.setItem(k, JSON.stringify(D)); });
  await p.reload(); await p.waitForSelector('nav'); await p.click('[data-act=set-tab][data-v=staff]'); return p; };
const who = (p, id) => p.click('#acc-' + id), area = (p, k) => p.click('#pm-area-' + k), on = (p, k, x) => p.locator(`[id="pm-${k}-${x}"]`), shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true });
const is = async (p, k, r, w) => { assert.equal(await on(p, k, 'r').getAttribute('aria-checked'), String(r), k); assert.equal(await on(p, k, 'w').getAttribute('aria-checked'), String(w), k); };
test('one person: starts with their role, only their own changes are saved, and nobody else is touched', async () => {
  const p = await team({ 'mail.drafts': { teacher: 'read' } }), mine = async want => { await p.waitForTimeout(200); assert.deepEqual(await saved(p), want); }; await who(p, 't-bea'); assert.match(await p.locator('#pmSay').innerText(), /Bea has what teachers start with/);
  let rows = 0; for (const a of new Set([...BOX.keys()].map(k => k.split('.')[0]))) { await area(p, a); rows += await p.locator('.acc-v').count(); } assert.equal(rows, BOX.size, 'every action is on the page');
  await area(p, 'mail'); await is(p, 'mail.drafts', true, false); await on(p, 'mail.drafts', 'w').click(); await on(p, 'mail.send', 'w').click(); await is(p, 'mail.drafts', true, true); await mine({ 'mail.drafts': { teacher: 'read', 't-bea': 'write' }, 'mail.send': { 't-bea': 'write' } }); assert.match(await p.locator('#pmSay').innerText(), /2 things set just for Bea/); assert.match(await p.locator('#pm-area-mail').innerText(), /2 of 3 · 2 edit/); await shot(p, 'access-wide');
  await on(p, 'mail.drafts', 'r').click(); await is(p, 'mail.drafts', false, false); await on(p, 'mail.drafts', 'r').click(); await mine({ 'mail.drafts': { teacher: 'read' }, 'mail.send': { 't-bea': 'write' } }); // the same as their role: nothing kept
  await who(p, 't-ann'); await area(p, 'mail'); await is(p, 'mail.drafts', true, false); assert.equal(await on(p, 'mail.send', 'w').getAttribute('aria-checked'), 'false'); await who(p, 't-bea'); await p.click('[data-act=perm-reset]'); await mine({ 'mail.drafts': { teacher: 'read' } }); assert.deepEqual(p.errs, []); await p.context().close();
});
test('starting with nothing: everything is off, only what is switched on counts, and a role brings theirs back', async () => {
  const p = await team({ 'mail.drafts': { teacher: 'read', 't-ann': 'write' }, 'shop.stock': { 't-bea': 'write' } }), mine = async want => { await p.waitForTimeout(250); assert.deepEqual(await saved(p), want); }, base = { 'mail.drafts': { teacher: 'read', 't-ann': 'write' } }, say = () => p.locator('#pmSay').innerText(), count = id => p.locator(`#acc-${id} .acc-c`).innerText(); await who(p, 't-bea');
  await p.selectOption('#accRole', 'nothing'); await mine({ ...base, '*': { 't-bea': 'none' } }); assert.equal(await count('t-bea'), '0 on · 0 edit'); assert.notEqual(await count('t-ann'), '0 on · 0 edit'); assert.match(await say(), /Bea can't use anything\. New features stay off too/); assert.equal(await p.inputValue('#accRole'), 'nothing'); await shot(p, 'access-nothing');
  assert.deepEqual([...new Set(await p.locator('.acc-gh > span').allInnerTexts())], ['No access']); await area(p, 'families'); await on(p, 'families.list', 'r').click(); await mine({ ...base, '*': { 't-bea': 'none' }, 'families.list': { 't-bea': 'read' } }); assert.match(await say(), /1 thing switched on for Bea/); assert.equal(await count('t-bea'), '1 on · 0 edit'); await shot(p, 'access-nothing-one');
  await p.click('[data-act=perm-reset]'); await mine({ ...base, '*': { 't-bea': 'none' } }); await p.reload(); await p.waitForSelector('nav'); await p.click('[data-act=set-tab][data-v=staff]'); assert.equal(await count('t-bea'), '0 on · 0 edit'); await who(p, 't-bea');
  await p.selectOption('#accRole', 'teacher'); await mine(base); assert.match(await say(), /Bea has what teachers start with/); await p.selectOption('#accRole', 'nothing'); await p.waitForTimeout(250); await p.selectOption('#accRole', 'desk'); await mine(base); assert.match(await say(), /what front desk start with/); assert.deepEqual(p.errs, []); await p.context().close();
});
test('someone who starts with nothing sees only My Day', async () => {
  const p = await open('teacher', null), id = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).staff[0].id); await p.evaluate(id => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.settings = D.settings.filter(x => x.key !== 'access').concat({ key: 'access', value: { '*': { [id]: 'none' }, 'mail.drafts': { teacher: 'write' } } }); localStorage.setItem(k, JSON.stringify(D)); }, id);
  await p.reload(); await p.waitForSelector('nav'); assert.equal(await p.locator('nav a:visible').count(), 1); await go(p, '#/families'); assert.match(await p.locator('#app').innerText(), /permissions don't include/); assert.deepEqual(p.errs, []); await p.context().close();
});
test('a whole group at once: all on, view only, all off', async () => {
  const p = await team(null), bulk = to => p.click('#pm-all-shop-' + to), txt = () => p.locator('#pm-area-shop span').innerText(); await who(p, 't-bea'); assert.equal(await txt(), 'No access'); await area(p, 'shop'); await bulk('all'); assert.equal(await txt(), 'Everything'); await is(p, 'shop.stock', true, true);
  await bulk('view'); await is(p, 'shop.stock', true, false); assert.equal(await on(p, 'shop.products', 'w').getAttribute('aria-checked'), 'false'); await p.waitForTimeout(250); assert.deepEqual(await saved(p), { 'shop.stock': { 't-bea': 'read' } }); await bulk('none'); await p.waitForTimeout(250); assert.deepEqual(await saved(p), {}); assert.deepEqual(p.errs, []); await p.context().close();
});
test('signing in: switch someone off and on, make them an owner, change their details, set a PIN, get a link', async () => {
  const p = await team(null), card = p.locator('.acc-p.on'), st = f => p.evaluate(f => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).staff.find(x => x.id === 't-bea')[f], f); await who(p, 't-bea');
  await p.click('#acc-on'); await card.locator('.chip:has-text("Can\'t sign in")').waitFor(); assert.equal(await st('active'), false); await p.click('#acc-on'); await p.waitForTimeout(150); assert.equal(await st('active'), true);
  await p.click('#acc-boss'); await p.waitForTimeout(150); assert.equal(await st('role'), 'owner'); assert.equal(await p.locator('.acc-grp').count(), 0); await p.click('#acc-boss'); await p.waitForTimeout(150); assert.equal(await st('role'), 'admin'); await p.selectOption('#accRole', 'desk'); await p.waitForTimeout(150); assert.equal(await st('role'), 'desk');
  assert.equal(await p.locator('[data-act=pin-new]').count(), 0, 'no mobile, no PIN'); await p.click('[data-act=staff-edit]'); await p.fill('[name=mobile]', '123'); await p.click('[data-form=staffedit] .pri'); await p.waitForSelector('.ferr'); await p.fill('[name=mobile]', '0400 000 012'); await p.click('[data-form=staffedit] .pri'); await p.waitForSelector('#modal', { state: 'detached' }); assert.equal(await st('mobile'), '0400 000 012');
  await p.click('[data-act=pin-new]'); await p.fill('[data-form=pinset] [name=pin]', '12'); await p.locator('[data-form=pinset]').evaluate(f => { f.noValidate = true; f.requestSubmit(); }); await p.waitForSelector('.ferr'); await p.fill('[data-form=pinset] [name=pin]', '2580'); await p.click('[data-form=pinset] .pri'); await p.waitForFunction(() => /has a PIN/.test(document.querySelector('.acc-p.on').innerText)); assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('"2580"'));
  await p.click('[data-act=pin-share]'); await p.waitForSelector('#pinLink'); assert.match(await p.inputValue('#pinLink'), /\/pin\/\?demo=1#\w{48}$/); await shot(p, 'access-link'); assert.deepEqual(p.errs, []); await p.context().close();
});
test('add someone with only a mobile; their card opens, ready for a PIN', async () => {
  const p = await team(null); await p.click('[data-act=staff-add]'); await p.fill('[data-form=staff] [name=name]', 'Cy Gamma'); await p.click('[data-form=staff] .pri'); await p.waitForSelector('.ferr'); await p.fill('[data-form=staff] [name=mobile]', '0400000013'); await p.click('[data-form=staff] .pri'); await p.waitForSelector('.acc-p.on:has-text("Cy Gamma")'); assert.ok(await p.locator('.acc-p.on [data-act=pin-new]').isVisible()); assert.deepEqual(p.errs, []); await p.context().close();
});
test('a manager sees the staff, but not the switches, and can\'t change an owner', async () => {
  const p = await open('admin', null, '#/settings'); await p.click('[data-act=set-tab][data-v=staff]'); assert.equal(await p.locator('[data-act=set-tab][data-v=access]').count(), 0); await who(p, 'other'); assert.equal(await p.locator('.acc-grp, #acc-boss, #accRole').count(), 0); assert.ok(await p.locator('#acc-on').isDisabled());
  await p.click('[data-act=staff-add]'); assert.equal(await p.locator('[data-form=staff] option[value=admin]').count(), 0); assert.deepEqual(p.errs, []); await p.context().close();
});
test('on a small phone everything fits, nothing overlaps and it is big enough to tap; the search finds people', async () => {
  const p = await team(null, { width: 360, height: 740 }); await who(p, 't-ann'); await area(p, 'families'); await shot(p, 'access-phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await p.evaluate(() => { const r = [...document.querySelectorAll('.acc-p :is(button,select,dt,dd)')].map(e => [e.id || e.textContent.trim().slice(0, 20), e.getBoundingClientRect(), e]); return r.flatMap(([n, a, e], i) => (e.tagName === 'BUTTON' && (a.height < 38 || e.scrollWidth > e.clientWidth + 1) ? [n + ' too small or cut off'] : []).concat(r.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(x => n + ' over ' + x[0]))); }), []);
  await p.emulateMedia({ colorScheme: 'dark' }); await shot(p, 'access-dark'); if (await p.locator('#accQ').count()) { await p.fill('#accQ', 'bea'); assert.equal(await p.locator('.acc-p:visible').count(), 1); await p.fill('#accQ', 'zzz'); assert.ok(await p.locator('#accNone').isVisible()); } assert.deepEqual(p.errs, []); await p.context().close();
});
test('the person signed in gets their own permissions on screen, not just their role\'s', async () => {
  const p = await open('teacher', null), id = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).staff[0].id), nav = k => p.locator(`.nav a[href="#/${k}"]`).count(); assert.equal(await nav('mail'), 0); assert.equal(await nav('families'), 1);
  await p.evaluate(id => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.settings = D.settings.filter(x => x.key !== 'access').concat({ key: 'access', value: { 'mail.drafts': { [id]: 'write' }, 'families.list': { [id]: 'none', teacher: 'write' } } }); localStorage.setItem(k, JSON.stringify(D)); }, id);
  await p.reload(); await p.waitForSelector('nav'); assert.equal(await nav('mail'), 1, 'given to this person'); assert.equal(await nav('families'), 0, 'taken from this person'); assert.deepEqual(p.errs, []); await p.context().close();
});
