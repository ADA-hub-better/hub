// Runs every test file, a few at a time, each with its own throwaway database, and fails if any test fails, hangs or finds nothing to run.
// tools/release.sh runs this before it pushes. By hand:   npm test     (some files only: npm test tests/speed/*.test.mjs)
import { spawn, execFileSync } from 'node:child_process';
import { globSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const LIMIT = Number(process.env.TEST_LIMIT || 300) * 1000, AT_ONCE = Math.max(1, Math.min(4, availableParallelism()));
const files = process.argv.length > 2 ? process.argv.slice(2) : globSync('tests/*/*.test.mjs').sort();
// settings meant for one test run by hand would make this check less than it says
const base = { ...process.env }; for (const k of ['UPTO', 'KEEP_DB', 'SHOTS', 'NODE_TEST_CONTEXT', 'NODE_OPTIONS']) delete base[k];

const ok = (cmd, ...a) => { try { execFileSync(cmd, a, { stdio: 'ignore' }); return true; } catch { return false; } };
const pg = process.env.PGBIN || (existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort().map(v => `/usr/lib/postgresql/${v}/bin`).at(-1) : ''), need = [];
if (!files.length) need.push('test files (none found)');
if (!pg || !existsSync(pg + '/initdb') || !ok('psql', '--version')) need.push('Postgres 16 (or name its folder in PGBIN)');
if (!ok(process.env.DENO || 'deno', '--version')) need.push('deno (on the PATH, or named in DENO)');
if (!ok(process.env.POSTGREST || 'postgrest', '--version')) need.push('postgrest (on the PATH, or named in POSTGREST)');
try { if (!existsSync(createRequire(import.meta.url)('playwright').chromium.executablePath())) need.push("Playwright's Chromium"); } catch { need.push('Playwright'); }
if (!ok('git', 'cat-file', '-e', '234c631')) need.push('the full git history (git fetch --unshallow)');
if (need.length) { console.error('The tests cannot run here. Missing:\n  ' + need.join('\n  ')); process.exit(1); }

const free = port => new Promise(done => { const s = createServer(); s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => s.close(() => done(true))); });
let next = 21000; // below the ports computers hand out by themselves; the speed tests also use this one + 68
const port = async () => { for (; next < 32000;) { const p = next; next += 100; if (await free(p) && await free(p + 68)) return p; } throw new Error('No free ports'); };
const running = new Set();
const stop = r => { try { process.kill(-r.child.pid, 'SIGKILL'); } catch {} // the whole group: node, browsers, deno, postgrest
  if (existsSync(r.dir + '/postmaster.pid')) { const c = `${pg}/pg_ctl -D ${r.dir} -m immediate stop`; process.getuid() === 0 ? ok('su', 'postgres', '-c', c) : ok('bash', '-c', c); }
  rmSync(r.dir, { recursive: true, force: true }); running.delete(r); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { for (const r of [...running]) stop(r); process.exit(1); });

async function run(file) {
  const p = await port(), dir = `${tmpdir()}/hub-test-${process.pid}-${p}`, t0 = Date.now(); let out = '', late = false;
  const child = spawn(process.execPath, ['--test', '--test-reporter=tap', file], { env: { ...base, PGPORT: String(p), PGDIR: dir }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }), r = { child, dir }; running.add(r);
  for (const s of [child.stdout, child.stderr]) s.on('data', d => out += d);
  const timer = setTimeout(() => { late = true; stop(r); }, LIMIT), code = await new Promise(done => { child.on('exit', done); child.on('error', () => done(1)); }); clearTimeout(timer); stop(r);
  const n = k => Number(out.match(new RegExp(`^# ${k} (\\d+)`, 'm'))?.[1] || 0), empty = out.includes('# Subtest: ' + file) || out.includes('# Subtest: ' + resolve(file)), good = code === 0 && !late && !empty && n('pass') > 0; // Node passes a file that has no tests, under the file's own name
  console.log(`${good ? 'ok  ' : 'FAIL'} ${file}  ${n('pass')} passed${n('fail') ? `, ${n('fail')} failed` : ''}${n('skipped') ? `, ${n('skipped')} skipped` : ''}${empty && code === 0 ? ', no tests in it' : ''}${late ? `, stopped after ${LIMIT / 1000}s` : ''}  ${Math.round((Date.now() - t0) / 1000)}s`);
  return { file, good, out, pass: n('pass') };
}
const t0 = Date.now(), queue = [...files], results = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
const bad = results.filter(r => !r.good);
for (const r of bad) console.error(`\n--- ${r.file}\n` + (r.out.split(/^(?=\s*# Subtest:)/m).filter(x => /^\s*not ok/m.test(x)).join('') || r.out).slice(-6000));
console.log(`\n${results.reduce((a, r) => a + r.pass, 0)} tests passed in ${results.length - bad.length} of ${results.length} files, ${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(bad.length ? 1 : 0);
