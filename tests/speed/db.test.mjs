// The faster database paths give every person exactly what the old ones did. Throwaway local Postgres. Run: npm run test:speed
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const psql = sql => new Promise((res, no) => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => c ? no(new Error(err)) : res(out.trim())); p.stdin.end(sql); });
const U = n => '00000000-0000-0000-0000-0000000000' + n, WHO = { owner: U('a1'), manager: U('a2'), desk: U('a3'), teacher: U('a4'), stranger: U('a5') };
const as = (w, sql) => psql(`begin; set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[w], email: w + '@example.com' })}'; ${sql}; rollback;`);
const js = readFileSync('site/app.js', 'utf8'), TABLES = [...js.match(/const TABLES = \[([\s\S]*?)\];/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]).concat('attendance', 'outbox');
before(() => execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'inherit' }));
for (const w of Object.keys(WHO)) test(`opening the hub in one request gives a ${w} the same as asking table by table`, async () => {
  const SEE = ['plans', 'products', 'event_groups', 'efc_members', 'event_bookings', 'pass_requests', 'parties', 'print_requests']; // read through a view that leaves the money out (0070)
  const same = TABLES.map(t => `'${t}', (select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]') = coalesce((select jsonb_agg(j order by j::text) from jsonb_array_elements(h.d -> '${t}') j), '[]') from ${SEE.includes(t) ? 'see_' + t : t} x)`);
  const out = JSON.parse(await as(w, `with h as materialized (select hub_load(current_date)::jsonb d) select jsonb_build_object(${same.slice(0, 30).join(',')}) || jsonb_build_object(${same.slice(30).join(',')}, 'n', (select count(*) from jsonb_object_keys(h.d))) from h`));
  assert.equal(out.n, TABLES.length); delete out.n; assert.deepEqual(Object.entries(out).filter(([, v]) => !v).map(([k]) => k), []);
});
test('a stranger gets no families, and someone signed out is refused', async () => { assert.equal(await as('stranger', `select json_array_length(hub_load(current_date) -> 'families')`), '0'); await assert.rejects(psql(`begin; set local role anon; select hub_load(current_date); rollback;`), /permission denied/); });
test('no list works out who you are once per row', async () => assert.equal(await psql(`select count(*) from pg_policies where schemaname = 'public' and (coalesce(qual,'') || coalesce(with_check,'')) ~ '(?<!SELECT )\\m(is_staff|is_admin|my_staff_id|can_area|can_do|can_any|is_owner)\\('`), '0'));
test('inbox numbers are the same as the list', async () => {
  const rows = [['epoch', true, 0], [null, true, 2], [null, true, 0], [null, false, 3], ['2026-01-01', true, 0], ['2026-03-01', true, 5]].map(([s, i, u], n) => `('zz${n}', 'T', 1, '2026-02-01', ${i}, ${s ? `'${s}'` : 'null'}, ${u}, 'sms', '${n % 2 ? 'open' : 'done'}')`);
  const out = await psql(`begin; insert into msg_threads (id, name, n, last_at, last_in, seen_at, unread, channels, status) values ${rows}; set local role authenticated; set local request.jwt.claims = '{"role":"authenticated","sub":"${WHO.owner}"}';
    select (inbox_counts('') ->> 'unread')::int, (select count(*) from inbox_list('unread')), (inbox_counts('') ->> 'open')::int, (select count(*) from inbox_list('open')), (inbox_counts('') ->> 'mine')::int, (select count(*) from inbox_list('mine')); rollback;`);
  const [a, b, c, d, e, f] = out.split('|').map(Number); assert.ok(a >= 3); assert.deepEqual([a, c, e], [b, d, f]);
});
