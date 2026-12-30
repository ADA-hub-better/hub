// Pages only download what they use, and the staff hub opens with one request, signed in for real against the local database.
// Needs POSTGREST (see tests/README.md). Run: npm run test:speed
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const SECRET = 'local-test-secret-local-test-secret-1234', PORT = Number(process.env.PGPORT || 54329) + 68, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', sub, exp: 4e9, email: 'owner@example.com' }); return h + '.' + createHmac('sha256', SECRET).update(h).digest('base64url'); };
let web, b, api;
before(async () => {
  execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { stdio: 'inherit' });
  const conf = tmpdir() + `/hub-speed-rest-${PORT}.conf`; writeFileSync(conf, `db-uri = "postgres://postgres@127.0.0.1:${process.env.PGPORT || 54329}/hub_test"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${SECRET}"\nserver-host = "127.0.0.1"\nserver-port = ${PORT}\ndb-max-rows = 1000\n`);
  api = spawn(process.env.POSTGREST || 'postgrest', [conf], { stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).status) break; } catch { await new Promise(r => setTimeout(r, 200)); } }
  web = await serve(); b = await chromium.launch();
});
after(async () => { await b?.close(); web?.close(); api?.kill(); });
async function open(path, { signedIn, prep } = {}) {
  const c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(), urls = [], errs = []; p.on('pageerror', e => errs.push(e.message));
  await c.route(u => !u.href.startsWith(web.url), async r => {
    const q = r.request(), u = new URL(q.url()), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, range', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H }); urls.push(q.method() + ' ' + u.host.split('.').pop() + u.pathname);
    if (!u.pathname.startsWith('/rest/v1/')) return r.fulfill({ status: 200, headers: H, contentType: 'application/json', body: u.pathname.endsWith('/user') ? '{"id":"00000000-0000-0000-0000-0000000000a1"}' : '{}' });
    const h = { 'content-type': 'application/json' }, a = q.headers(); if (/^Bearer ey/.test(a.authorization || '')) h.authorization = a.authorization; if (a.prefer) h.prefer = a.prefer;
    const x = await fetch(`http://127.0.0.1:${PORT}` + u.pathname.slice(8) + u.search, { method: q.method(), headers: h, body: q.postData() || undefined }); await r.fulfill({ status: x.status, headers: H, contentType: 'application/json', body: x.status === 204 ? '' : await x.text() });
  });
  p.on('request', r => { if (r.url().startsWith(web.url)) urls.push(new URL(r.url()).pathname.replace(/\.[0-9a-f]{8}\./, '.')); });
  if (signedIn) await c.addInitScript(([t, sub]) => localStorage.setItem('sb-fsnholfgynnksapwqpyx-auth-token', JSON.stringify({ access_token: t, refresh_token: 'x', token_type: 'bearer', expires_in: 1e6, expires_at: 4e9, user: { id: sub, email: 'owner@example.com' } })), [token(signedIn), signedIn]);
  if (prep) await prep(p); await p.goto(web.url + path); await p.waitForTimeout(1200); return { c, p, urls, errs, has: x => urls.some(u => u.includes(x)) };
}
describe('speed', { concurrency: 3 }, () => {
  for (const path of ['/book/', '/trial/', '/me/', '/sign/', '/spot/', '/e/', '/join/', '/pass/', '/calendar/']) it(path + ' leaves out the staff library, the demo and Google', async () => {
    const o = await open(path); for (const x of ['supabase.js', 'demo', 'google', 'gstatic', '/a/app.js', '/a/db.js']) assert.ok(!o.has(x), x + ' in ' + o.urls); assert.deepEqual(o.errs, []); assert.doesNotMatch(await o.p.innerText('body'), /Loading/); await o.c.close();
  });
  it('the staff hub opens with one data request and shows the families', async () => {
    const o = await open('/#/families', { signedIn: '00000000-0000-0000-0000-0000000000a1' }); await o.p.waitForSelector('nav');
    assert.equal(o.urls.filter(u => u.includes('/rpc/hub_load')).length, 1); assert.ok(o.urls.filter(u => /^GET .*\/rest\//.test(u)).length <= 3, o.urls.join('\n')); assert.ok(await o.p.locator('a[href^="#/family/"]').count()); assert.ok(!o.has('demo')); assert.deepEqual(o.errs, []); await o.c.close();
  });
  it('the staff hub still opens when the database does not have the one-request version yet', async () => {
    const o = await open('/#/families', { signedIn: '00000000-0000-0000-0000-0000000000a1', prep: p => p.route(/rpc\/hub_load/, r => r.fulfill({ status: r.request().method() === 'OPTIONS' ? 200 : 404, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, content-profile' }, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function public.hub_load(p_today) in the schema cache"}' })) }); await o.p.waitForSelector('nav');
    assert.ok(o.urls.filter(u => /^GET .*\/rest\//.test(u)).length > 30); assert.ok(await o.p.locator('a[href^="#/family/"]').count()); assert.deepEqual(o.errs, []); await o.c.close();
  });
  it('someone not on the staff list sees no families', async () => { const o = await open('/#/families', { signedIn: '00000000-0000-0000-0000-0000000000a5' }); assert.equal(await o.p.locator('nav').count(), 0); await o.c.close(); });
  it('a parent link works for real, and the game arrives after the page', async () => {
    const o = await open('/me/?t=' + 'a'.repeat(64)); await o.p.waitForSelector('.ptabs'); assert.deepEqual(o.errs, []); assert.ok(!o.has('supabase.js')); await o.p.waitForFunction(() => window.StarStage, null, { timeout: 5000 }); assert.ok(o.urls.indexOf('/a/game.js') > o.urls.findIndex(u => u.includes('portal_get')));
    await o.p.locator('.ptabs [data-act=play]').click(); await o.p.waitForSelector('.ss'); await o.c.close();
  });
  it('Play tapped before the game has arrived still opens it, and with no signal says so', async () => {
    let block = true; const o = await open('/me/?t=' + 'a'.repeat(64), { prep: p => p.route(/\/a\/game\./, r => block ? r.abort() : r.continue()) }); await o.p.locator('.ptabs [data-act=play]').click(); await o.p.waitForSelector('.toast'); assert.match(await o.p.innerText('.toast'), /signal/); block = false; await o.p.locator('.ptabs [data-act=play]').click(); await o.p.waitForSelector('.ss'); await o.c.close();
  });
  it('a refused request shows the database message', async () => { const o = await open('/book/'); assert.match(await o.p.evaluate(() => DB.rpc('portal_message', { p_token: 'x', p_text: 'hello' }).catch(e => e.message)), /Link not valid/); await o.c.close(); });
  it('the joining form is filled in and signed for real', async () => {
    const sql = q => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', process.env.PGPORT || '54329', '-U', 'postgres', 'hub_test', '-c', q]).toString().trim(), T = 'j'.repeat(64);
    sql(`insert into joins (token, family_id, kids, weekly, terms, terms_v) values ('${T}', '00000000-0000-0000-0000-0000000000f2', '[{"student_id":"00000000-0000-0000-0000-0000000000c2","name":"Ben Beta","plan":"1 class"}]', 35, '[{"title":"Payments","body":"Weekly"}]', 'v1')`);
    const o = await open('/join/?t=' + T), p = o.p, next = () => p.click('.nav2 .pri'); p.setDefaultTimeout(5000); await p.click('[data-go]'); await p.fill('[name=emergency_name]', 'Gran'); await p.fill('[name=emergency_phone]', '0499000111'); await p.check('[name=consent]'); await next();
    await p.fill('[name=dob0]', '2017-03-04'); await p.locator('.yn label').first().click(); await next(); await p.check('[name=agree]'); await next(); const r = await p.locator('#pad').boundingBox(); await p.mouse.move(r.x + 20, r.y + 20); await p.mouse.down(); await p.mouse.move(r.x + 150, r.y + 90, { steps: 4 }); await p.mouse.up(); await next();
    await p.waitForSelector('.done'); assert.equal(sql("select j.status, s.dob, s.media_ok, f.emergency_name from joins j join families f on f.id = j.family_id join students s on s.family_id = f.id"), 'signed|2017-03-04|t|Gran'); assert.deepEqual(o.errs, []); await o.c.close();
  });
});
