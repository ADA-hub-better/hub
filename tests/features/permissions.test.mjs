// Settings → Permissions: every button and form has its permission, each role only gets what it may use, and the switches work. Run: npm run test:features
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
const FREE_ACT = readFileSync(new URL('./free-actions.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean), FREE_FORM = ['jterms'];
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
test('an owner switches permissions, one action at a time, and only changes are saved', async () => {
  const p = await open('owner', null, '#/settings'); await p.click('[data-act=set-tab][data-v=access]');
  const on = (k, x) => p.locator(`[id="pm-${k}-${x}"]`), is = async (k, r, w) => { assert.equal(await on(k, 'r').getAttribute('aria-checked'), String(r)); assert.equal(await on(k, 'w').getAttribute('aria-checked'), String(w)); };
  await p.click('#pm-by-role'); await p.click('#pm-who-teacher'); assert.equal(await p.locator('.pm-g .pm-c').count(), BOX.size, 'every action is on the page');
  await is('families.notes', true, false); await on('families.notes', 'w').click(); await is('families.notes', true, true); await p.waitForTimeout(200); assert.deepEqual(await saved(p), { 'families.notes': { teacher: 'write' } });
  await on('families.notes', 'r').click(); await is('families.notes', false, false); await p.waitForTimeout(200); assert.deepEqual(await saved(p), { 'families.notes': { teacher: 'none' } });
  await on('families.notes', 'r').click(); await p.waitForTimeout(200); assert.deepEqual(await saved(p), {}, 'back to the default leaves nothing saved');
  const sum = () => p.locator('.pm-g:has(#pm-area-mail) .pm-s').innerText(); assert.equal(await sum(), '0 of 3 on · 0 edit'); await on('mail.drafts', 'w').click(); await on('mail.send', 'w').click(); await p.waitForTimeout(300); assert.deepEqual(await saved(p), { 'mail.drafts': { teacher: 'write' }, 'mail.send': { teacher: 'write' } }, 'two quick changes are both kept'); assert.equal(await sum(), '2 of 3 on · 1 edit');
  const all = v => p.click('#pm-all-mail-' + v), mail = async () => { await p.waitForTimeout(200); const v = await saved(p); return ['drafts', 'send', 'optouts'].map(k => (v['mail.' + k] || {}).teacher || '-').join(' '); };
  await all('edit'); assert.equal(await mail(), 'write write write'); assert.ok(await p.isDisabled('#pm-all-mail-edit')); await all('view'); assert.equal(await mail(), 'read - read', 'things you can only do go off'); await all('off'); assert.equal(await mail(), '- - -'); assert.ok(await p.isDisabled('#pm-all-mail-off')); await all('on'); assert.equal(await mail(), 'read write read');
  p.on('dialog', d => d.accept()); await p.click('[data-act=perm-reset]'); await p.waitForTimeout(200); assert.deepEqual(await saved(p), {}); assert.deepEqual(p.errs, []); await p.context().close();
});
test('only owners see the Permissions tab', async () => { const p = await open('admin', null, '#/settings'); assert.equal(await p.locator('[data-act=set-tab][data-v=access]').count(), 0); assert.ok(await p.locator('[data-act=set-tab]').count() > 3); await p.context().close(); });
test('the switches fit a phone, are big enough to tap, and an area closes again', async () => { const p = await open('owner', null, '#/settings', { width: 360, height: 740 }); await p.click('[data-act=set-tab][data-v=access]'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.click('.pm-ph >> nth=0'); assert.equal(await p.locator('.pm-g .pm-c').count(), 0, 'groups start closed on a phone'); await p.click('#pm-area-inbox'); assert.equal(await p.locator('.pm-g .pm-c').count(), 2); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); for (const x of ['.pm-sw', '.pm-e', '.pm-all button']) { const b = await p.locator(x).first().boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, x); } if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/person-phone.png' }); await p.click('#pm-area-inbox'); assert.equal(await p.locator('.pm-g .pm-c').count(), 0); await p.context().close(); });
test('one person: starts with their role, their own changes win, a role change leaves them alone, and it can be undone', async () => {
  const p = await open('owner', { 'mail.drafts': { teacher: 'read' } }, '#/settings'); p.on('dialog', d => d.accept());
  const st = await p.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff = D.staff.filter(x => x.role === 'owner'); for (const [id, name] of [['t-ann', 'Ann Alpha'], ['t-bea', 'Bea Beta']]) D.staff.push({ ...D.staff[0], id, name, role: 'teacher', email: id + '@example.com', user_id: null }); localStorage.setItem(k, JSON.stringify(D)); return D.staff.length; }); assert.ok(st >= 3); await p.reload(); await p.waitForSelector('nav');
  await p.click('[data-act=set-tab][data-v=staff]'); assert.equal(await p.locator('[data-act=perm-person]').count(), 2, 'not for owners'); await p.click('[data-act=perm-person][data-id=t-bea]'); assert.equal(await p.getAttribute('#pm-who-t-bea', 'aria-expanded'), 'true');
  const on = (k, x) => p.locator(`[id="pm-${k}-${x}"]`), is = async (k, r, w) => { assert.equal(await on(k, 'r').getAttribute('aria-checked'), String(r)); assert.equal(await on(k, 'w').getAttribute('aria-checked'), String(w)); };
  assert.match(await p.locator('#pmSay').innerText(), /Bea has the same as Teachers/); await is('mail.drafts', true, false); await on('mail.drafts', 'w').click(); await is('mail.drafts', true, true); await p.waitForTimeout(200);
  assert.deepEqual(await saved(p), { 'mail.drafts': { teacher: 'read', 't-bea': 'write' } }); assert.match(await p.locator('#pmSay').innerText(), /1 thing set just for Bea/); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/person-wide.png' });
  await p.click('#pm-who-t-ann'); assert.equal(await p.locator('.pm-body').count(), 1, 'one person at a time'); await is('mail.drafts', true, false); await p.click('#pm-by-role'); await p.click('#pm-who-teacher'); await is('mail.drafts', true, false); await on('mail.drafts', 'r').click(); await p.waitForTimeout(200);
  assert.deepEqual(await saved(p), { 'mail.drafts': { 't-bea': 'write' } }); await p.click('#pm-by-person'); await is('mail.drafts', false, false); await p.click('#pm-who-t-bea'); await is('mail.drafts', true, true);
  await p.click('[data-act=perm-reset]'); await is('mail.drafts', false, false); await p.waitForTimeout(200); assert.deepEqual(await saved(p), {});
  const staff = () => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).staff.find(x => x.id === 't-bea')); await p.click('#pm-active'); await p.waitForTimeout(300); assert.equal((await staff()).active, false); assert.match(await p.locator('#pm-who-t-bea').innerText(), /Turned off/); await p.click('#pm-active'); await p.waitForTimeout(300); assert.equal((await staff()).active, true);
  await p.selectOption('#pm-role', 'desk'); await p.waitForTimeout(300); assert.equal((await staff()).role, 'desk'); assert.match(await p.locator('#pmSay').innerText(), /same as Front desk/); assert.deepEqual(p.errs, []); await p.context().close();
});
test('the person signed in gets their own permissions on screen, not just their role\'s', async () => {
  const p = await open('teacher', null), id = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).staff[0].id), nav = k => p.locator(`.nav a[href="#/${k}"]`).count(); assert.equal(await nav('mail'), 0); assert.equal(await nav('families'), 1);
  await p.evaluate(id => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.settings = D.settings.filter(x => x.key !== 'access').concat({ key: 'access', value: { 'mail.drafts': { [id]: 'write' }, 'families.list': { [id]: 'none', teacher: 'write' } } }); localStorage.setItem(k, JSON.stringify(D)); }, id);
  await p.reload(); await p.waitForSelector('nav'); assert.equal(await nav('mail'), 1, 'given to this person'); assert.equal(await nav('families'), 0, 'taken from this person'); assert.deepEqual(p.errs, []); await p.context().close();
});
test('when everyone is an owner it says so, and one person fits a phone', async () => {
  const p = await open('owner', null, '#/settings', { width: 360, height: 740 }); await p.click('[data-act=set-tab][data-v=access]'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok((await p.locator('.pm-ph').first().boundingBox()).height >= 44);
  await p.click('[data-act=set-tab][data-v=staff]'); assert.deepEqual(await p.evaluate(() => { const r = [...document.querySelectorAll('.staff-it :is(select,button,.t,.s)')].map(e => [e.textContent.trim().slice(0, 20), e.getBoundingClientRect(), e.scrollWidth > e.clientWidth + 1 && e.tagName === 'BUTTON']); return r.flatMap(([n, a, cut], i) => (cut ? [n + ' is cut off'] : []).concat(r.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(x => n + ' over ' + x[0]))); }), [], 'staff rows overlap'); await p.click('[data-act=set-tab][data-v=access]');
  await p.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); D.staff.forEach(x => { x.role = 'owner'; }); localStorage.setItem(k, JSON.stringify(D)); }); await p.reload(); await p.waitForSelector('nav'); await p.click('[data-act=set-tab][data-v=access]');
  assert.match(await p.locator('#main').innerText(), /Everyone here is an owner/); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/person-none.png' }); await p.click('#main .card [data-act=set-tab]'); assert.ok(await p.locator('[data-form=staff]').count()); assert.deepEqual(p.errs, []); await p.context().close();
});
