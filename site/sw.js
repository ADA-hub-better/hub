// Ascendance Hub service worker: the app opens instantly and offline; data always comes live from Supabase.
// Bump VERSION with every release so staff get the update prompt.
const VERSION = 'hub-2026-12-17d';
const SHELL = ['./', 'app.css', 'app.js', 'db.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest',
  'img/logo.png', 'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png', 'img/maskable-512.png', 'img/apple-touch-icon.png', 'img/favicon-32.png',
  'sign/', 'offline'];
// Cloudflare Pages serves pages without .html (offline.html redirects to offline), and a service worker must not answer with a redirect.
const page = res => res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res;

// (a plain local server has offline.html rather than offline, so try that too)
const grab = u => fetch(u, { cache: 'reload' }).then(r => r.ok || /\.|\/$/.test(u) ? r : fetch(u + '.html', { cache: 'reload' }));
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => grab(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, page(r)); }))))); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return; // Supabase, GHL and everything live go straight to the network
  if (u.pathname.endsWith('/sw.js')) return;
  if (r.mode === 'navigate') {
    // pages: the newest from the network, else the saved copy, else the offline page
    e.respondWith(fetch(r).then(res => { res = page(res); if (res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(r, c)); } return res; })
      .catch(async () => (await caches.match(r, { ignoreSearch: true })) || (u.pathname === '/' || u.pathname.endsWith('/index.html') ? caches.match('./') : null) || caches.match('offline')));
    return;
  }
  // files: the saved copy straight away, refreshed in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(r, { ignoreSearch: true });
    const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
