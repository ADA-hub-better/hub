// The privacy rules, checked in the test database: consent, photo answers, opting out, deleting a family, clearing old copies. Made-up families only.
import test, { before } from 'node:test'; import assert from 'node:assert/strict'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.PGPORT || '54329', PGUSER: 'postgres', PGDATABASE: 'hub_test' };
const U = x => '00000000-0000-0000-0000-0000000000' + x, WHO = { owner: U('a1'), manager: U('a2'), desk: U('a3'), teacher: U('a4') };
const psql = sql => new Promise(res => { const p = spawn('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], { env }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', c => res({ ok: c === 0, out: out.trim(), err: err.trim() })); p.stdin.end(sql); });
const as = who => who === 'db' ? 'reset role; reset request.jwt.claims;' : who === 'anon' ? `set local role anon; set local request.jwt.claims = '{"role":"anon"}';` : `set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: WHO[who] })}';`;
/** steps: [who, sql] pairs, run in one go and undone at the end; gives back everything they printed */
const story = async (...steps) => { const r = await psql('begin; ' + steps.map(([w, q]) => as(w) + ' ' + q + ';').join('\n') + ' rollback;'); assert.ok(r.ok, r.err); return r.out.split('\n'); };
const refused = async (re, ...steps) => { const r = await psql('begin; ' + steps.map(([w, q]) => as(w) + ' ' + q + ';').join('\n') + ' rollback;'); assert.equal(r.ok, false, 'it was allowed: ' + r.out); assert.match(r.err, re); };
before(() => execFileSync(fileURLToPath(new URL('../security/db.sh', import.meta.url)), { env, stdio: 'inherit' }));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const ANN = 'a'.repeat(64), BOB = 'b'.repeat(64), AVA = U('c1'), F1 = U('f1'), F2 = U('f2'), last = a => a[a.length - 1];
const pass = o => `select pass_request('${JSON.stringify({ parent_first: 'Cat', mobile: '0422000001', child_first: 'Kit', school_year: '2', ...o })}')`;
const book = (kid, o) => `select event_book('${JSON.stringify({ slug: 'test-camp', parent_first: 'Cat', parent_last: 'New', mobile: '0422000001', email: 'cat@example.com', kids: [{ first: 'Kit', last: 'New', age: '7', ...kid }], sessions: ['00000000-0000-0000-0000-000000000102'], ...o })}')`;

// ---- consent
test('a booking without the parent tick is refused', async () => { await refused(/tick the box/, ['anon', pass({ consent: false })]); await refused(/tick the box/, ['anon', book({}, { consent: '' })]); });
test('the tick is kept with its date and version', async () => assert.equal(last(await story(['anon', pass({ consent: true, consent_v: 'v1' })], ['db', "select consent_at is not null, consent_v from pass_requests"])), 't|v1'));
test('an event booking keeps it on the booking and the new family', async () => assert.equal(last(await story(['anon', book({}, { consent: true, consent_v: 'v1' })], ['db', "select b.consent_v, f.consent_v from event_bookings b join families f on f.id = b.family_id"])), 'v1|v1'));
test('a page opened before the update still books, marked as not recorded', async () => assert.equal(last(await story(['anon', pass({})], ['db', "select consent_at is null from pass_requests"])), 't'));
test('date of birth and suburb are not kept, even if an old page sends them', async () => assert.equal(last(await story(['anon', pass({ dob: '2018-01-01', suburb: 'Miranda' })], ['db', "select dob is null, suburb is null from pass_requests"])), 't|t'));

// ---- photos
test('nobody starts as a yes', async () => assert.equal(last(await story(['db', "select count(*) from students where media_ok"])), '0'));
test('a parent answers for their own child only', async () => {
  assert.equal(last(await story(['anon', `select portal_photo('${ANN}','${AVA}',true)`], ['db', `select media_ok, media_at is not null from students where id='${AVA}'`])), 't|t');
  await refused(/not valid/, ['anon', `select portal_photo('${BOB}','${AVA}',true)`]); });
test('a health update without a photo answer leaves photos as not asked', async () => assert.equal(last(await story(['anon', `select portal_update('${ANN}','${AVA}','Nuts',null,'v1')`], ['db', `select s.media_ok is null, s.medical, f.consent_v from students s join families f on f.id=s.family_id where s.id='${AVA}'`])), 't|Nuts|v1'));
test('an old open page can still save health details', async () => assert.equal(last(await story(['anon', `select portal_update(p_token => '${ANN}', p_student => '${AVA}', p_medical => 'Nuts', p_media_ok => false)`], ['db', `select media_ok, medical from students where id='${AVA}'`])), 'f|Nuts'));
test('an event form: an answer is kept, no answer means not asked', async () => {
  for (const [v, want] of [[{ photo_ok: 'true' }, 't'], [{ photo_ok: 'false' }, 'f'], [{}, 'null'], [{ photo_ok: null }, 'null']]) assert.equal(last(await story(['anon', book(v)], ['db', "select coalesce(media_ok::text,'null') from students where first='Kit'"])).slice(0, 4), { t: 'true', f: 'fals', null: 'null' }[want]); });
test('an event form can turn photos off for a child on file, never on', async () => {
  const ann = o => book({ first: 'Ava', last: 'Alpha', ...o }, { mobile: '0411000001' }), look = ['db', `select coalesce(media_ok::text,'null') from students where id='${AVA}'`];
  assert.equal(last(await story(['db', `update students set media_ok=true where id='${AVA}'`], ['anon', ann({ photo_ok: 'false' })], look)), 'false');
  assert.equal(last(await story(['db', `update students set media_ok=false where id='${AVA}'`], ['anon', ann({ photo_ok: 'true' })], look)), 'false'); });

// ---- opting out
const sms = (id, body, ago = 0) => ['db', `insert into msg_messages (id, conv_id, dir, channel, body, at) values ('${id}','t1','in','sms','${body}', now() - interval '${ago} minutes')`];
const T1 = ['db', "update msg_threads set phone='+61411000001', mobile9='411000001' where id='t1'"], isOut = ['db', "select opted_out('sms','0411 000 001')"];
test('texting STOP opts out, START opts back in, and the newest one counts', async () => {
  for (const w of ['STOP', 'stop please', 'Unsubscribe', 'Opt out.']) assert.equal(last(await story(T1, sms('s1', w), isOut)), 't', w);
  assert.equal(last(await story(T1, sms('s1', 'STOP', 9), sms('s2', 'START'), isOut)), 'f');
  assert.equal(last(await story(T1, sms('s2', 'START'), sms('s1', 'STOP', 9), isOut)), 'f', 'messages can arrive out of order'); });
test('a normal message with the word stop is not an opt-out', async () => { for (const w of ['Which bus stop is closest?', 'Can we stop classes in June?', 'start time?']) assert.equal(last(await story(T1, sms('s1', w), isOut)), 'f', w); });
const auto = key => ['db', `insert into outbox (automation, family_id, channel, to_addr, body, status) values ('${key}','${F1}',(select channel from automations where key='${key}'),case (select channel from automations where key='${key}') when 'sms' then '0411000001' else 'ann@example.com' end,'x','queued'); select status, unsub_token is not null from outbox`];
test('marketing is never lined up for someone who opted out, but booking messages are', async () => {
  const mail = ['db', "insert into automations (key,flow,name,description,channel,body) values ('news','care','News','','email','x')"], key = async (mk, ch) => mk && ch === 'email' ? 'news' : (await psql(`select key from automations where marketing=${mk} and channel='${ch}' and audience='family' order by key limit 1`)).out;
  const out = ['anon', `select portal_prefs('${ANN}',false,false)`];
  for (const ch of ['sms', 'email']) {
    const m = await key(true, ch), f = await key(false, ch); assert.ok(m, 'no marketing ' + ch);
    assert.match(last(await story(mail, out, auto(m))), /^skipped/); assert.match(last(await story(mail, auto(m))), ch === 'email' ? /^(queued|recorded)\|t/ : /^(queued|recorded)/); if (f) assert.match(last(await story(out, auto(f))), /^(queued|recorded)/); } });
test('a new number or email keeps the choice', async () => assert.equal(last(await story(['anon', `select portal_prefs('${ANN}',false,false)`], ['anon', `select portal_contact('${ANN}','0433000009','new@example.com')`], ['db', "select opted_out('sms','0433000009'), opted_out('email','new@example.com')"])), 't|t'));
test('only the owner changes what counts as marketing', async () => { const q = "update automations set marketing=false where key='birthday'", look = ['db', "select marketing from automations where key='birthday'"]; assert.equal(last(await story(['manager', q], look)), 't'); assert.equal(last(await story(['owner', q], look)), 'f'); });
test('strangers and teachers cannot read or change the opt-out lists', async () => { await refused(/permission denied/, ['anon', 'select * from text_suppress']); await refused(/row-level/, ['teacher', "insert into text_suppress (mobile9) values ('411000001')"]); assert.equal(last(await story(['desk', "insert into text_suppress (mobile9) values ('411000001')"], isOut)), 't'); });

// ---- asking to delete
test('asking twice in the parent app is one request, and staff get a to-do', async () => assert.equal(last(await story(['anon', `select portal_delete_request('${ANN}','please')`], ['anon', `select portal_delete_request('${ANN}')`], ['db', "select (select count(*) from privacy_requests), (select count(*) from tasks where title like 'Privacy:%')"])), '1|1'));
test('the public form says the same thing whether or not we know them', async () => { const q = m => ['anon', `select privacy_request('{"name":"Someone","mobile":"${m}"}')`]; assert.equal(last(await story(q('0411000001'))), last(await story(q('0499999999')))); });
test('the public form stops repeats and nonsense', async () => { const q = ['anon', `select privacy_request('{"name":"Someone","mobile":"0411000001"}')`]; await refused(/have your request/, q, q, q, q); await refused(/Please add your name/, ['anon', `select privacy_request('{"name":"X"}')`]); });
test('requests are only for owners and admins', async () => { const mk = ['anon', `select portal_delete_request('${ANN}')`]; assert.equal(last(await story(mk, ['desk', 'select count(*) from privacy_requests'])), '0'); await refused(/permission denied/, ['anon', 'select * from privacy_requests']); assert.equal(last(await story(mk, ['manager', 'select count(*) from privacy_requests'])), '1'); });

// ---- deleting
const ask = (tok = ANN) => ['anon', `select portal_delete_request('${tok}')`], ready = ['manager', `update privacy_requests set steps='{"identity":"x","billing":"x"}'`], erase = ['manager', "select family_erase((select id from privacy_requests limit 1))"];
const full = ['db', `update students set medical='Asthma', dob='2017-01-01', photo='students/ava.jpg', media_ok=true, efc_id='E1' where id='${AVA}';
  update msg_threads set phone='+61411000001', mobile9='411000001', contact_id='G1' where id='t1'; insert into ghl_contacts (id,name,phone,mobile9,email) values ('G1','Ann Alpha','+61411000001','411000001','ann@example.com');
  insert into efc_members (id,student,parent,mobile,email) values ('E1','Ava Alpha','Ann Alpha','0411000001','ann@example.com');
  insert into notes (family_id,body) values ('${F1}','private note'); insert into outbox (family_id,channel,to_addr,body,status) values ('${F1}','sms','0411000001','hi','sent');
  insert into pass_requests (parent_first,mobile,child_first) values ('Ann','0411 000 001','Ava'); insert into incidents (what,person,student_id,family_id) values ('Sprained wrist','Ava Alpha','${AVA}','${F1}'); update holds set cert_file='${PNG}' where family_id='${F1}'`];
test('nothing is deleted until staff have checked who it is and that billing is finished', () => refused(/check it.s really them/, ask(), erase));
test('front desk cannot delete a family', () => refused(/permissions don't include/, ask(), ready, ['desk', "select family_erase(gen_random_uuid())"]));
test('a family with a running membership cannot be deleted', () => refused(/still have a membership/, ['db', `insert into plans (id,name,weekly_price) values ('${U('99')}','P',30); insert into memberships (student_id,plan_id,start_date,status) values ('${AVA}','${U('99')}',current_date,'active')`], ask(), ready, erase));
test('deleting clears every copy, and keeps signed and injury records with names only', async () => {
  const out = await story(full, ask(), ready, erase,
    ['db', `select parent_first, email is null, mobile is null, erased_at is not null, portal_token <> '${ANN}' from families where id='${F1}'`],
    ['db', `select first, medical is null, dob is null, photo is null, efc_id is null, media_ok from students where id='${AVA}'`],
    ['db', `select (select count(*) from msg_threads), (select count(*) from msg_messages), (select count(*) from ghl_contacts), (select count(*) from efc_members), (select count(*) from notes), (select count(*) from outbox), (select count(*) from pass_requests)`],
    ['db', `select (select count(*) from holds where family_id='${F1}' and cert_file is null), (select count(*) from incidents), (select kept from privacy_requests)`],
    ['db', `select count(*) from families where id='${F2}' and email='bob@example.com'`]);
  const [other, kept, gone, kid, fam] = out.reverse(); assert.equal(fam, 'Ann|t|t|t|t'); assert.equal(kid, 'Ava|t|t|t|t|f'); assert.equal(gone, '0|0|0|0|0|0|0'); assert.match(kept, /^1\|1\|.*"agreements": 1/); assert.equal(other, '1'); });
test('with nothing to keep, the family is gone completely', async () => assert.equal(last(await story(['db', `delete from sign_requests; delete from holds`], ask(), ready, erase, ['db', `select (select count(*) from families where id='${F1}'), (select count(*) from students where id='${AVA}')`])), '0|0'));
test('the next EFC or GHL sync does not bring them back, until they join again', async () => {
  const sync = ['db', `insert into ghl_contacts (id,name,phone) values ('G1','Ann','+61411000001'),('G2','Zed','+61455000000'); insert into msg_threads (id,name,contact_id,phone) values ('t9','Ann','G1','+61411000001'); insert into efc_members (id,student,mobile) values ('E1','Ava','0411000001'); select (select string_agg(id,',') from ghl_contacts), (select count(*) from msg_threads where id='t9'), (select count(*) from efc_members)`];
  assert.equal(last(await story(full, ask(), ready, erase, sync)), 'G2|0|0');
  assert.equal(last(await story(full, ask(), ready, erase, ['db', "insert into families (parent_first,parent_last,mobile) values ('Ann','Alpha','0411 000 001')"], sync)), 'G1,G2|1|1'); });
test('what we remember about a deleted family is a code, not their number', async () => { const r = await story(full, ask(), ready, erase, ['db', "select string_agg(h,' ') from private.erased"]); assert.ok(!/411000001|ann@/.test(last(r))); assert.ok(last(r).length > 100); });
test('a shared mobile stays with the other family', async () => assert.equal(last(await story(['db', `update families set mobile='0411000001' where id='${F2}'`], full, ask(), ready, erase, ['db', "select (select count(*) from msg_threads), (select count(*) from private.erased where h in (private.eh('m','411000001'), private.eh('ghl','G1')))"])), '1|0'));
test('someone who is not in the hub: their enquiry and messages go', async () => assert.equal(last(await story(['db', "insert into pass_requests (parent_first,mobile,child_first) values ('Zoe','0477000001','Zed'); insert into msg_threads (id,name,phone) values ('t7','Zoe','+61477000001')"], ['anon', `select privacy_request('{"name":"Zoe Z","mobile":"0477 000 001"}')`], ready, erase, ['db', "select (select count(*) from pass_requests), (select count(*) from msg_threads where id='t7'), (select count(*) from families)"])), '0|0|2'));
test('it can only be finished with every step ticked, and then only the name and dates stay', async () => {
  await refused(/every step/, ask(), ready, erase, ['manager', 'select privacy_finish((select id from privacy_requests))']);
  assert.equal(last(await story(ask(), ready, erase, ['manager', `update privacy_requests set status='done'`], ['db', 'select status from privacy_requests'])), 'open');
  assert.equal(last(await story(full, ask(), ready, erase, ['manager', `update privacy_requests set steps = steps || '{"efc":"x","ghl":"x","stripe":"x","gmail":"x","told":"x"}'`], ['manager', 'select privacy_finish((select id from privacy_requests))'], ['db', "select status, name, mobile is null, email is null from privacy_requests"])), 'done|Ann Alpha|t|t'); });
test('no more messages to a deleted family', async () => assert.match(last(await story(full, ask(), ready, erase, ['db', `insert into outbox (automation,family_id,channel,to_addr,body,status) values ('pass_welcome','${F1}','sms','0411000001','x','queued'); select status from outbox`])), /skipped/));

// ---- clearing old copies
test('certificates go 12 months after the hold ends, not before', async () => assert.equal(last(await story(['db', `update holds set cert_file='${PNG}', start_date=current_date-500, end_date=current_date-380 where id='${U('d1')}'; update holds set cert_file='${PNG}', start_date=current_date-400, end_date=current_date-300 where id='${U('d2')}'; select privacy_tidy(); select string_agg((cert_file is null)::text, ',' order by id) from holds`])), 'true,false'));
test('messages over 12 months old are cleared and cannot be synced back in', async () => assert.equal(last(await story(['db', "update msg_messages set at = now() - interval '13 months' where id='m1'; insert into msg_messages (id,conv_id,dir,channel,body,at) values ('new','t1','in','sms','hi',now()),('old','t1','in','sms','hi',now() - interval '14 months'); select privacy_tidy(); select string_agg(id,',') from msg_messages"])), 'new'));
test('GHL contacts with no contact for 12 months are hidden from staff, families never are', async () => assert.equal(last(await story(['db', `insert into ghl_contacts (id,name,phone,added_at) values ('old','Old lead','+61466000001',now()-interval '2 years'),('fam','Ann','+61411000001',now()-interval '2 years'),('new','New lead','+61466000002',now()); select ghl_quiet()`], ['owner', "select string_agg(id,',' order by id) from ghl_contacts"])), 'fam,new'));
test('the clean-up jobs cannot be called from outside', async () => { for (const f of ['privacy_tidy()', 'ghl_quiet()']) for (const w of ['anon', 'desk']) await refused(/permission denied/, [w, 'select ' + f]); });
