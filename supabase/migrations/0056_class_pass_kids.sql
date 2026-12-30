-- The class pass page (/book/) works like the free trial page, 30 Dec 2026: up to three children in one booking, and it asks about photos and
-- marketing (0055 puts a "no" on the opt-out list when staff book it). A page still open on the old form sends one child_first: that still works.
create or replace function public.pass_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); ref uuid; cid uuid; sd date; ok_at timestamptz; ks jsonb; k jsonb; n int; is_full boolean := false;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  ks := case when p ? 'kids' then p->'kids' else jsonb_build_array(jsonb_build_object('first', p->>'child_first', 'last', p->>'child_last', 'year', p->>'school_year', 'medical', p->>'medical', 'class_id', p->>'class_id', 'date', p->>'start_date')) end;
  if jsonb_typeof(ks) is distinct from 'array' then raise exception 'Please add your child.'; end if;
  n := jsonb_array_length(ks); if n not between 1 and 3 then raise exception 'Please book one to three children at a time.'; end if;
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or exists (select 1 from jsonb_array_elements(ks) x where length(trim(coalesce(x->>'first', ''))) < 1) then
    raise exception 'Please fill in your name, mobile and your child''s name.'; end if;
  if p ? 'kids' and not p ? 'consent' then raise exception 'Please tick the box to say you are the parent or guardian and agree to our privacy page.'; end if;
  ok_at := consent_check(p);
  for k in select * from jsonb_array_elements(ks) loop
    begin cid := nullif(k->>'class_id', '')::uuid; exception when others then cid := null; end;
    if exists (select 1 from classes where id = cid and active and class_regulars(id) >= capacity) then is_full := true; end if;
  end loop;
  if sent_before('pass', p->>'key') then return jsonb_build_object('ok', true, 'again', true, 'full', is_full); end if;
  if (select count(*) from pass_requests where right(regexp_replace(mobile, '\D', '', 'g'), 9) = right(mob, 9) and created_at > now() - interval '1 day') + n > 6
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We have your request already. We will be in touch soon.'; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  for k in select * from jsonb_array_elements(ks) loop
    begin cid := nullif(k->>'class_id', '')::uuid; exception when others then cid := null; end;
    if not exists (select 1 from classes where id = cid and active) then cid := null; end if;
    begin sd := nullif(k->>'date', '')::date; exception when others then sd := null; end;
    if sd < syd_today() or sd > syd_today() + 121 then sd := null; end if;
    insert into pass_requests (parent_first, parent_last, mobile, email, child_first, child_last, school_year, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status, consent_at, consent_v, utm, photo_ok, marketing_ok)
    values (left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), left(lower(trim(p->>'email')), 120),
      left(trim(k->>'first'), 60), left(trim(k->>'last'), 60), left(k->>'year', 4), left(k->>'medical', 300),
      cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500), 'new', ok_at, case when ok_at is not null then left(p->>'consent_v', 20) end, utm_line(p),
      case p->>'photo_ok' when 'true' then true when 'false' then false end, case p->>'marketing_ok' when 'true' then true when 'false' then false end);
  end loop;
  return jsonb_build_object('ok', true, 'full', is_full);
end $$;
