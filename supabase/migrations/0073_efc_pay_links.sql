-- The family's own EFC payment link, made when they sign the joining form (30 Dec 2026, Tate), the way AMA OS does it.
-- The paylink function asks here what was agreed, gets the link from EFC (POST members/{id}/sign-up) and saves it on the form.
-- Settings key 'efc_join' {"mode": "off" | "test" | "on"}, owners only. Off until an owner changes it. Test: only forms where every child's name has "test" in it.
-- A payment link staff typed in always wins. Families already paying in EFC stay with the office, so nobody is charged twice.
-- Checked by tests/features/pay-link.test.mjs.
alter table public.plans add column if not exists efc_package text check (efc_package ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.joins add column if not exists pay_until timestamptz, add column if not exists pay_try timestamptz, add column if not exists efc_member text;

create or replace function public.pay_link_mode() returns text language sql stable security definer set search_path = public as $$
  select case when value ->> 'mode' in ('test', 'on') then value ->> 'mode' else 'off' end from (select (select value from settings where key = 'efc_join') as value) x $$;

/* What to ask EFC for, from the signed form. {url} when there is one already, {skip} when the office sets it up, {wait} when another tab is making it. */
create or replace function public.pay_link_claim(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare j joins; f families; s students; pkg text; mode text := pay_link_mode(); test boolean; first_on date; names text;
begin
  select * into j from joins where token = p_token and length(p_token) >= 32 for update;
  if j.id is null or j.status <> 'signed' or j.done_at is not null then return jsonb_build_object('skip', 'not a form waiting for payment'); end if;
  if j.pay_url is not null and (j.pay_until is null or j.pay_until > now() + interval '10 minutes') then return jsonb_build_object('url', j.pay_url); end if;
  if mode = 'off' then return jsonb_build_object('skip', 'switched off'); end if;
  select * into f from families where id = j.family_id;
  select bool_and(x.first || ' ' || x.last ~* 'test'), string_agg(x.first || ' ' || x.last || ': ' || (k ->> 'plan'), chr(10) order by n) into test, names
    from jsonb_array_elements(j.kids) with ordinality q(k, n) join students x on x.id::text = k ->> 'student_id' and x.family_id = f.id;
  if mode = 'test' and not coalesce(test, false) then return jsonb_build_object('skip', 'test mode'); end if;
  if mode = 'on' and j.efc_member is null and (j.facts ->> 'exist' = 'Yes' or exists (select 1 from efc_members m where m9(m.mobile) in (m9(f.mobile), m9(f.mobile2)) or lower(trim(m.email)) = lower(trim(f.email)))) then
    return jsonb_build_object('skip', 'already in EFC'); end if;
  select * into s from students where id::text = j.kids -> 0 ->> 'student_id' and family_id = f.id;
  select efc_package into pkg from plans where id::text = j.kids -> 0 ->> 'plan_id' or (not (j.kids -> 0 ? 'plan_id') and name = j.kids -> 0 ->> 'plan') limit 1;
  if s.id is null or pkg is null then return jsonb_build_object('skip', 'no EFC package chosen for ' || coalesce(j.kids -> 0 ->> 'plan', 'this membership')); end if;
  if j.weekly <= 0 then return jsonb_build_object('skip', 'nothing to pay each week'); end if;
  if j.pay_try > now() - interval '1 minute' then return jsonb_build_object('wait', true); end if;
  update joins set pay_try = now() where id = j.id;
  first_on := greatest(syd_today(), case when j.facts ->> 'start' ~ '^\d{4}-\d\d-\d\d$' then (j.facts ->> 'start')::date end);
  return jsonb_build_object('id', j.id, 'member', j.efc_member, 'package', pkg, 'first_on', first_on, 'first_pay', j.due + j.weekly, 'weekly', j.weekly,
    'child', jsonb_build_object('first', s.first, 'last', s.last, 'dob', s.dob), 'parent', jsonb_build_object('first', f.parent_first, 'last', f.parent_last, 'mobile', f.mobile, 'email', f.email),
    'note', 'Ascendance Hub: joining form ' || j.ref || ', signed ' || to_char(j.signed_at at time zone 'Australia/Sydney', 'DD Mon YYYY') || chr(10) || names || chr(10) || 'Family weekly: $' || j.weekly
      || chr(10) || 'First payment: $' || (j.due + j.weekly) || ' on ' || to_char(first_on, 'DD Mon YYYY') || case when j.due > 0 then ' = $' || j.due || ' ' || coalesce(j.due_note, 'when they join') || ' + the first week' else ' = the first week' end
      || case when jsonb_array_length(j.kids) > 1 then chr(10) || 'One payment for the whole family, on the first child''s record.' else '' end);
end $$;

/* The member is saved as soon as it is known, so a second try never adds the child to EFC again. */
create or replace function public.pay_link_save(p_id uuid, p_member text, p_url text default null, p_until timestamptz default null, p_error text default null) returns void language plpgsql security definer set search_path = public as $$
declare j joins;
begin
  update joins set efc_member = coalesce(p_member, efc_member), pay_url = coalesce(p_url, pay_url), pay_until = case when p_url is null then pay_until else p_until end where id = p_id returning * into j;
  if p_url is not null then update tasks set title = replace(title, 'Set up their payments in EFC and start the membership.', 'They have their EFC payment link: check it went through in EFC'
      || case when jsonb_array_length(j.kids) > 1 then ', add their other children there' else '' end || ', then start the membership.') where family_id = j.family_id and title like 'Joining form signed (' || j.ref || ')%'; end if;
  if p_url is not null or p_error is not null then insert into audit (action, detail) values ('efc_pay_link', jsonb_strip_nulls(jsonb_build_object('join', j.id, 'ref', j.ref, 'ok', p_url is not null, 'error', left(p_error, 240)))); end if;
end $$;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.join_get(text,boolean)'::regprocedure);
  n := replace(d, 'case when j.status = ''signed'' and j.done_at is null then j.pay_url end,', 'case when j.status = ''signed'' and j.done_at is null and (j.pay_until is null or j.pay_until > now() + interval ''10 minutes'') then j.pay_url end, ''pay_auto'', j.done_at is null and pay_link_mode() <> ''off'',');
  if n = d then raise exception 'join_get: place not found'; end if; execute n;
end $$;
revoke all on function public.pay_link_mode(), public.pay_link_claim(text), public.pay_link_save(uuid, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.pay_link_mode(), public.pay_link_claim(text), public.pay_link_save(uuid, text, text, timestamptz, text) to service_role;

-- staff read plans through see_plans (0070), which is made again to include the new column
select private.money_views();
