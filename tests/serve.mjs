// A tiny web server for the site folder, for tests only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../site', import.meta.url)), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
export const serve = () => new Promise(done => {
  const s = createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.includes('..')) return r.writeHead(400).end(); if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(root + p); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end('Not found'); } });
  s.listen(0, '127.0.0.1', () => done({ url: 'http://127.0.0.1:' + s.address().port, close: () => { s.closeAllConnections(); s.close(); } }));
});
