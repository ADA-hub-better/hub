-- The joining fee is paid on the spot, as EFC's own sign-up fee, when the family starts more than 2 weeks from now (Tate, 31 Dec 2026).
-- Starting within 2 weeks stays as it was: the fee and the first week go together in the first payment. Only pay_link_claim (0073, with the special rate line from 0074) changes.
create or replace function public.pay_link_claim(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare j joins; f families; s students; pkg text; mode text := pay_link_mode(); test boolean; first_on date; names text; upfront numeric;
begin
  select * into j from joins where token = p_token and length(p_token) >= 12 for update;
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
  upfront := case when first_on > syd_today() + 14 then greatest(j.due, 0) else 0 end;
  return jsonb_build_object('id', j.id, 'member', j.efc_member, 'package', pkg, 'first_on', first_on, 'sign_fee', upfront, 'first_pay', j.due - upfront + j.weekly, 'weekly', j.weekly,
    'child', jsonb_build_object('first', s.first, 'last', s.last, 'dob', s.dob), 'parent', jsonb_build_object('first', f.parent_first, 'last', f.parent_last, 'mobile', f.mobile, 'email', f.email),
    'note', 'Ascendance Hub: joining form ' || j.ref || ', signed ' || to_char(j.signed_at at time zone 'Australia/Sydney', 'DD Mon YYYY') || chr(10) || names || chr(10) || 'Family weekly: $' || j.weekly
      || case when upfront > 0 then chr(10) || 'Paid at sign-up: $' || upfront || ' ' || coalesce(j.due_note, 'when they join') else '' end
      || chr(10) || 'First payment: $' || (j.due - upfront + j.weekly) || ' on ' || to_char(first_on, 'DD Mon YYYY') || case when j.due - upfront > 0 then ' = $' || j.due || ' ' || coalesce(j.due_note, 'when they join') || ' + the first week' else ' = the first week' end
      || case when j.facts -> 'sp' ->> 'why' is not null then chr(10) || 'Special rate approved by ' || coalesce(j.facts -> 'sp' ->> 'by', 'a manager') || ': ' || (j.facts -> 'sp' ->> 'why') else '' end
      || case when jsonb_array_length(j.kids) > 1 then chr(10) || 'One payment for the whole family, on the first child''s record.' else '' end);
end $$;
