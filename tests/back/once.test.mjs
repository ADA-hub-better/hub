// The same form sent twice is saved once. Made-up people on a throwaway local Postgres. Run: npm run test:back
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: !c, out: out.trim(), err })); p.stdin.end(sql); });
const anon = `set local role anon; set local request.jwt.claims = '{"role":"anon"}';`, A = 'a'.repeat(64), B = 'b'.repeat(64);
const both = async (one, two, look) => { const r = await psql(`begin; ${anon} ${one}; ${two}; reset role; ${look}; rollback;`); assert.ok(r.ok, r.err); return r.out.split('\n').pop(); };
before(() => execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'inherit' }));
const K = '11111111-2222-3333-4444-555555555555', K2 = K.replace('1111', '9999');
const pass = (key, o) => `select pass_request('${JSON.stringify({ parent_first: 'Cat', mobile: '0422000009', child_first: 'Mia', school_year: '3', key, ...o })}')`;
const ask = (key, t = A) => `select portal_request('${t}','hold',null,null,null,'Broken wrist'${key ? `,'${key}'` : ''})`, msg = (key, t = A) => `select portal_message('${t}','Running late'${key ? `,'${key}'` : ''})`;
const N = { pass: `select count(*) from pass_requests where mobile = '0422000009'`, ask: `select count(*) from tasks where title like 'Parent hub:%'`, msg: `select count(*) from tasks where title like 'Message from the parent app%'` };
test('a class pass sent twice is one booking', async () => assert.equal(await both(pass(K), pass(K), N.pass), '1'));
test('a different class pass is still a second booking', async () => assert.equal(await both(pass(K), pass(K2, { child_first: 'Leo' }), N.pass), '2'));
test('a parent request sent twice is one task', async () => assert.equal(await both(ask(K), ask(K), N.ask), '1'));
test('a parent message sent twice is one task', async () => assert.equal(await both(msg(K), msg(K), N.msg), '1'));
test('the same key from another family is not swallowed', async () => assert.equal(await both(msg(K), msg(K, B), N.msg), '2'));
test('pages opened before the update (no key) still work', async () => assert.equal(await both(ask(), msg(), `select count(*) from tasks where title like 'Parent hub:%' or title like 'Message from%'`), '2'));
test('a send that failed can be sent again with the same key', async () => {
  await psql(`begin; ${anon} select portal_message('${A}','x','${K}'); commit;`); // too short: refused
  assert.equal(await both(msg(K), 'select 1', N.msg), '1');
});
test('ten copies at the same moment are one booking', async () => {
  const k = 'race-' + K, r = await Promise.all(Array.from({ length: 10 }, () => psql(`begin; ${anon} ${pass(k, { mobile: '0422000010' })}; select pg_sleep(0.3); commit;`)));
  assert.ok(r.every(x => x.ok), r.find(x => !x.ok)?.err);
  assert.equal((await psql(`select count(*) from pass_requests where mobile = '0422000010'`)).out, '1');
});
test('strangers cannot call the key check directly', async () => assert.equal((await psql(`begin; ${anon} select sent_before('pass','${K}'); rollback;`)).ok, false));
