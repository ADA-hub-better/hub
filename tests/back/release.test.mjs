// A phone with the last release saved opens the new one: pages and scripts must match. Run: npm run test:back
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, globSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const OLD = '234c631', T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
test('every page asks for the scripts of this release', () => {
  const v = readFileSync('site/sw.js', 'utf8').match(/'hub-([^']+)'/)[1];
  for (const f of globSync('site/**/*.html')) for (const m of readFileSync(f, 'utf8').matchAll(/(?:src|href)="(?!https?:)([^"]+\.(?:js|css)[^"]*)"/g)) assert.ok(m[1].endsWith('?v=' + v), f + ' ' + m[1]);
});
test('a phone with the old release saved: parent pages open without errors, then offline works', { timeout: 60000 }, async () => {
  let old = true;
  const s = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; if (p === '/offline') p = '/offline.html';
    try { const b = old ? execFileSync('git', ['show', `${OLD}:site${p}`], { maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }) : readFileSync('site' + p); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain', 'cache-control': 'no-cache' }).end(b); } catch { r.writeHead(404).end(); } });
  await new Promise(k => s.listen(0, '127.0.0.1', k)); const U = 'http://localhost:' + s.address().port, b = await chromium.launch(), c = await b.newContext(), p = await c.newPage();
  try {
    await p.goto(U + '/?demo=1'); await p.waitForSelector('nav'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('nav');
    for (const u of ['/book/?demo=1', '/me/?demo=1', '/e/?demo=1']) { await p.goto(U + u); await p.waitForTimeout(500); }
    old = false;
    for (const u of ['/book/?demo=1', '/me/?demo=1', '/e/?demo=1']) { const q = await c.newPage(), errs = []; await q.goto(U + u); await q.waitForTimeout(1500); q.on('pageerror', e => errs.push(e.message)); assert.ok(await q.evaluate(() => !!P.draft), u); await q.reload(); await q.waitForTimeout(600); assert.deepEqual(errs, [], u); await q.close(); }
    await p.goto(U + '/?demo=1'); await p.waitForSelector('nav'); // the new release takes over, then no signal
    await p.evaluate(async () => { const g = await navigator.serviceWorker.getRegistration(); await g.update(); const w = g.installing || g.waiting; if (w) { if (w.state !== 'installed') await new Promise(k => w.addEventListener('statechange', () => w.state === 'installed' && k())); w.postMessage('skip-waiting'); } }).catch(() => {});
    await p.waitForTimeout(1500); await p.goto(U + '/?demo=1'); await p.waitForSelector('nav'); assert.ok(await p.evaluate(() => !!window.Back), 'new release running');
    await c.setOffline(true); await new Promise(k => { s.closeAllConnections(); s.close(k); }); await p.goto(U + '/?demo=1'); await p.waitForSelector('nav'); assert.ok(await p.evaluate(() => !!window.Back), 'offline');
  } finally { await b.close(); s.closeAllConnections(); s.close(); }
});
