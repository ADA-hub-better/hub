-- Once a family's payments are set up, each child is enrolled in EFC on the programs of their classes, as AMA OS does (31 Dec 2026, Tate).
-- A timer calls the paylink function (act "tick"). It asks here what EFC should have (efc_enrol_next), does it, and reports back (efc_enrol_done).
-- Only families whose payment link the hub made, and only while payment links are on (or "Test only", for children with "test" in their name).
-- What EFC should have is worked out again each time, so a class added later in the hub goes to EFC too. Nothing is ever taken off in EFC
-- after that first time, because a program holds the child's level: the office gets a to-do instead. Checked by tests/features/efc-enrol.test.mjs.
alter table public.joins add column if not exists efc_set jsonb not null default '{}', add column if not exists efc_try timestamptz;

/* The classes one child should be on, and if their membership allows them. Until staff start the membership, the classes suggested on the form count too. */
create or replace function private.efc_want(j public.joins, k jsonb) returns jsonb language sql stable security definer set search_path = public, private as $$
  with s as (select * from students where id::text = k ->> 'student_id' and family_id = j.family_id),
  m as (select plan_id from memberships where student_id = (select id from s) and status in ('active', 'hold', 'cancelling') order by start_date desc, created_at desc limit 1),
  p as (select * from plans where id = coalesce((select plan_id from m), (select x.id from plans x where x.id::text = k ->> 'plan_id' or (not (k ? 'plan_id') and x.name = k ->> 'plan') limit 1))),
  c as (select distinct x.id, efc_style(x.name) style from classes x where x.age_group <> 'star' and (
      x.id in (select class_id from enrolments where student_id = (select id from s) and (end_date is null or end_date >= syd_today()))
      or (not exists (select 1 from m) and x.active and j.facts -> 'cls' -> (k ->> 'student_id') ? x.id::text))),
  n as (select coalesce(style, 'other') style, count(*)::int n from c group by 1),
  w as (select (select id from s) id, (select first from s) first, (select last from s) last, (select dob from s) dob, (select efc_id from s) efc_id, (select name from p) plan, (select classes_per_week from p) allowed,
    coalesce((select sum(n) from n), 0)::int total, coalesce((select jsonb_object_agg(style, case when (select classes_per_week from p) is null then null else n end order by style) from n), '{}') programs,
    (select case (year_groups(school_year))[1] when 'tiny' then 'Tiny Stars' when 'shooting' then 'Shooting Stars' when 'shining' then 'Shining Stars' when 'future' then 'Future Stars' when 'all' then 'All Stars' end from s) grp,
    (select jsonb_build_object('style', efc_style(x.name), 'name', x.name, 'date', e.start_date, 'start', to_char(x.start_time, 'HH24:MI')) from enrolments e join classes x on x.id = e.class_id where e.id::text = j.firsts ->> (k ->> 'student_id') and e.start_date >= syd_today()) first_class)
  select to_jsonb(w) || jsonb_build_object('hash', md5(programs::text || coalesce(plan, '') || coalesce(first_class::text, ''))) from w where id is not null
$$;
revoke all on function private.efc_want(public.joins, jsonb) from public, anon, authenticated;

create or replace function private.efc_todo(p_family uuid, p_title text) returns void language sql security definer set search_path = public as $$
  insert into tasks (title, family_id) select left(p_title, 300), p_family where not exists (select 1 from tasks where family_id = p_family and title = left(p_title, 300) and not done) $$;
revoke all on function private.efc_todo(uuid, text) from public, anon, authenticated;

/* Work for the timer: {check} asks EFC if the family has finished paying (their page may be shut), {kids} are the children to put right in EFC. */
create or replace function public.efc_enrol_next() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare j joins; k jsonb; w jsonb; was jsonb; kids jsonb; res jsonb := '[]'; mode text := pay_link_mode(); f families; i int := 0; pos int;
begin
  if mode = 'off' then return res; end if;
  for j in select x.* from joins x join families y on y.id = x.family_id and y.erased_at is null where x.status = 'signed' and x.efc_member is not null and (x.efc_try is null or x.efc_try < now() - interval '4 minutes')
      and (x.paid_at is not null or (x.pay_until is not null or x.pay_try is not null) and x.signed_at > now() - interval '14 days') order by x.efc_try nulls first, x.signed_at desc limit 60 for update of x skip locked loop
    exit when i >= 6;
    update joins set efc_try = now() where id = j.id;
    if mode = 'test' and exists (select 1 from jsonb_array_elements(j.kids) q left join students s on s.id::text = q ->> 'student_id' where coalesce(s.first || ' ' || s.last, '') !~* 'test') then continue; end if;
    if j.paid_at is null then i := i + 1; res := res || jsonb_build_object('id', j.id, 'token', j.token, 'member', j.efc_member, 'check', true); continue; end if;
    select * into f from families where id = j.family_id; kids := '[]'; pos := 0;
    for k in select * from jsonb_array_elements(j.kids) loop
      pos := pos + 1; w := efc_want(j, k); if w is null or (w ->> 'total')::int = 0 then continue; end if; -- no classes yet: they are chosen when the first class is booked or the membership starts
      was := coalesce(j.efc_set -> (w ->> 'id'), '{}'); if was ->> 'hash' = w ->> 'hash' and (was ->> 'ok' = 'true' or coalesce((was ->> 'tries')::int, 0) >= 3) then continue; end if;
      if (w ->> 'allowed') is not null and (w ->> 'total')::int > (w ->> 'allowed')::int then
        perform efc_todo(j.family_id, format('EFC: %s %s has %s classes a week but %s allows %s. Fix their classes or membership in the hub, and EFC is updated by itself.', w ->> 'first', w ->> 'last', w ->> 'total', w ->> 'plan', w ->> 'allowed'));
        update joins set efc_set = jsonb_set(efc_set, array[w ->> 'id'], was || jsonb_build_object('hash', w ->> 'hash', 'ok', false, 'tries', 3, 'error', 'more classes than the membership allows')) where id = j.id; continue; end if;
      kids := kids || (w || jsonb_build_object('head', pos = 1, 'new', not was ? 'programs', 'member', coalesce(was ->> 'member', case when pos = 1 then j.efc_member else w ->> 'efc_id' end), 'booked', coalesce(was -> 'booked', 'null')));
    end loop;
    if kids <> '[]' then i := i + 1; res := res || jsonb_build_object('id', j.id, 'member', j.efc_member, 'signed', (j.signed_at at time zone 'Australia/Sydney')::date, 'ref', j.ref,
      'start', greatest(syd_today(), case when j.facts ->> 'start' ~ '^\d{4}-\d\d-\d\d$' then (j.facts ->> 'start')::date end), 'parent', jsonb_build_object('first', f.parent_first, 'last', f.parent_last, 'mobile', f.mobile, 'email', f.email), 'kids', kids); end if;
  end loop;
  return res;
end $$;

/* What happened for one child. p {hash, member, ok, error, final, programs, booked, warn: [text]} */
create or replace function public.efc_enrol_done(p_join uuid, p_kid uuid, p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare j joins; s students; was jsonb; tries int; gone text; t text; ok boolean := coalesce((p ->> 'ok')::boolean, false);
begin
  select * into j from joins where id = p_join for update; select * into s from students where id = p_kid and family_id = j.family_id; if s.id is null then return; end if;
  was := coalesce(j.efc_set -> s.id::text, '{}'); tries := case when ok then 0 when coalesce((p ->> 'final')::boolean, false) then 3 when was ->> 'hash' = p ->> 'hash' then coalesce((was ->> 'tries')::int, 0) + 1 else 1 end;
  if ok then
    select string_agg(x, ', ') into gone from jsonb_object_keys(coalesce(was -> 'programs', '{}')) x where not (p -> 'programs') ? x;
    if gone is not null then perform efc_todo(j.family_id, format('EFC: %s %s no longer does %s. Take it off their EFC programs if they have finished with it (their level goes too).', s.first, s.last, gone)); end if;
  end if;
  update joins set efc_set = jsonb_set(efc_set, array[s.id::text], (was - 'error') || jsonb_strip_nulls(jsonb_build_object('hash', p ->> 'hash', 'ok', ok, 'tries', tries, 'error', left(p ->> 'error', 240), 'at', now(), 'member', coalesce(p ->> 'member', was ->> 'member'), 'booked', coalesce(p ->> 'booked', was ->> 'booked'))
    || case when ok then jsonb_build_object('programs', p -> 'programs') else '{}' end)) where id = j.id;
  if p ->> 'member' is not null and s.efc_id is null and not exists (select 1 from students where efc_id = p ->> 'member') then update students set efc_id = p ->> 'member' where id = s.id; end if;
  for t in select jsonb_array_elements_text(coalesce(p -> 'warn', '[]')) loop perform efc_todo(j.family_id, format('EFC: %s %s: %s', s.first, s.last, t)); end loop;
  if not ok and tries >= 3 then perform efc_todo(j.family_id, format('EFC: %s %s could not be put on their programs (%s). Please do it in EFC.', s.first, s.last, left(p ->> 'error', 120))); end if;
  insert into audit (action, detail) values ('efc_enrol', jsonb_strip_nulls(jsonb_build_object('join', j.id, 'ref', j.ref, 'student', s.id, 'ok', ok, 'programs', p -> 'programs', 'error', left(p ->> 'error', 240))));
end $$;
revoke all on function public.efc_enrol_next(), public.efc_enrol_done(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.efc_enrol_next(), public.efc_enrol_done(uuid, uuid, jsonb) to service_role;

do $$ declare d text; n text; begin -- erasing a family forgets their EFC record here too
  d := pg_get_functiondef('public.family_erase(uuid)'::regprocedure); n := replace(d, 'why = null, facts = null, pay_url = null', 'why = null, facts = null, efc_member = null, efc_set = ''{}'', pay_url = null'); if n = d then raise exception 'family_erase: place not found'; end if; execute n; end $$;
select private.money_views();

select cron.schedule('hub-efc-enrol', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://fsnholfgynnksapwqpyx.supabase.co/functions/v1/paylink',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := jsonb_build_object('cron', (select k from private.cron_key limit 1), 'act', 'tick'),
    timeout_milliseconds := 60000)
  where public.pay_link_mode() <> 'off' and exists (select 1 from public.joins where status = 'signed' and efc_member is not null)
$$);
