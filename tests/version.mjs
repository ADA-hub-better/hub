// Each release: node tests/version.mjs 2026-12-23a
// Puts the version on every script and style link and in sw.js, so a page never runs with scripts from another release.
import { readFileSync as rd, writeFileSync as wr, globSync } from 'node:fs';
const v = process.argv[2]; if (!/^\d{4}-\d\d-\d\d[a-z]$/.test(v || '')) throw new Error('Give a version like 2026-12-23a');
for (const f of globSync('site/**/*.html')) wr(f, rd(f, 'utf8').replace(/((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"/g, `$1?v=${v}"`));
wr('site/sw.js', rd('site/sw.js', 'utf8').replace(/const VERSION = 'hub-[^']*'/, `const VERSION = 'hub-${v}'`));
