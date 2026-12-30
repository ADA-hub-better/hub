// Makes the files the pages load: smaller copies of site/*.js and *.css in site/a/, each named after its contents, so phones can
// keep them for good and never mix releases. Edit the files in site/, then:   npm run build 2026-12-23a     (check only: npm run build check)
import { readFileSync as rd, writeFileSync as wr, readdirSync, mkdirSync, rmSync, existsSync, globSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const FILES = { 'demo.js': 'demo.js', 'game.js': 'me/game.js', 'config.js': 'config.js', 'ui.js': 'ui.js', 'supabase.js': 'vendor/supabase.js', 'db.js': 'db.js', 'pub.js': 'pub.js', 'parent.js': 'parent.js', 'booking.js': 'booking.js', 'back.js': 'back.js', 'calendar.js': 'calendar.js', 'app.js': 'app.js', 'app.css': 'app.css', 'parent.css': 'parent.css', 'booking.css': 'booking.css', 'calendar.css': 'calendar.css' };
const arg = process.argv[2] || '', check = arg === 'check', LIST = 'site/a/files.json', had = existsSync(LIST) ? JSON.parse(rd(LIST, 'utf8')) : { version: '', files: {}, before: [] };
if (!check && !/^\d{4}-\d\d-\d\d[a-z]$/.test(arg)) throw new Error('Give a version like 2026-12-23a');
const names = {}, out = {}, stale = [];
const point = t => t.replace(/\/a\/([\w-]+)(?:\.[0-9a-f]{8})?\.(js|css)\b/g, (m, n, x) => { const f = names[n + '.' + x]; if (!f) throw new Error('Not built yet: ' + m); return '/a/' + f; });
for (const [n, src] of Object.entries(FILES)) { // files that name others come after them
  const [base, x] = n.split('.'), code = point(rd('site/' + src, 'utf8')), t = src.startsWith('vendor/') ? code : transformSync(code, { loader: x, minify: true, target: 'es2020', legalComments: 'none' }).code;
  names[n] = `${base}.${createHash('sha256').update(t).digest('hex').slice(0, 8)}.${x}`; out[names[n]] = t;
}
const put = (f, t) => { if (existsSync(f) && rd(f, 'utf8') === t) return; if (check) stale.push(f); else wr(f, t); };
mkdirSync('site/a', { recursive: true });
for (const [f, t] of Object.entries(out)) put('site/a/' + f, t);
for (const f of globSync('site/**/index.html').concat('site/sw.js')) { let t = point(rd(f, 'utf8')); if (f.endsWith('sw.js') && !check) t = t.replace(/const VERSION = 'hub-[^']*'/, `const VERSION = 'hub-${arg}'`); put(f, t); }
if (check) { if (stale.length) { console.error('Run npm run build <version>: out of date: ' + stale.join(', ')); process.exit(1); } console.log('up to date'); process.exit(); }
// the release before stays, for pages still open on it
const before = had.version === arg ? had.before : Object.values(had.files), keep = new Set([...Object.keys(out), ...before]);
for (const f of readdirSync('site/a')) if (f !== 'files.json' && !keep.has(f)) rmSync('site/a/' + f);
wr(LIST, JSON.stringify({ version: arg, files: names, before }, null, 1) + '\n');
console.log(Object.entries(out).map(([f, t]) => `${f} ${(t.length / 1024).toFixed(0)} KB`).join('\n'));
