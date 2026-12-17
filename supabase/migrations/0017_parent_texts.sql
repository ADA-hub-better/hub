-- Parent links: message templates (record only until approved), and website bookings always arrive as
-- "new" so the desk decides: book a pass in another class, or put them on the class waitlist.

insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort) values
('portal_invite','parents','Parent app link','Sent when staff text a family their parent app link.','sms','family',null,
'Hi {parent}, here is your Ascendance parent app: {link} See your classes, book make-ups and update medical details. Save it to your home screen.',200),
('reenrol_invite','parents','Re-enrolment','Sent when re-enrolment links are created for the new year.','sms','family',null,
'Hi {parent}, it''s time to lock in {students}''s spot for {round} at Ascendance Academy. It takes 30 seconds: {link}',210),
('spot_offer','parents','Waitlist spot offer','Sent when a spot opens and staff offer it to the next family on the waitlist.','sms','family',null,
'Hi {parent}, great news: a spot has opened in {class} for {students}. We can hold it for 48 hours. Tap to say yes or no: {link}',220)
on conflict (key) do nothing;

create or replace function public.pass_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); ref uuid; cid uuid; sd date;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or length(trim(coalesce(p->>'child_first', ''))) < 1 then
    raise exception 'Please fill in your name, mobile and your child''s name.'; end if;
  if (select count(*) from pass_requests where regexp_replace(mobile, '\D', '', 'g') = mob and created_at > now() - interval '1 day') >= 3
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We have your request already. We will be in touch soon.'; end if;
  begin cid := nullif(p->>'class_id', '')::uuid; exception when others then cid := null; end;
  if cid is not null and not exists (select 1 from classes where id = cid and active) then cid := null; end if;
  begin sd := nullif(p->>'start_date', '')::date; exception when others then sd := null; end;
  if sd is not null and (sd < syd_today() or sd > syd_today() + 120) then sd := null; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  insert into pass_requests (parent_first, parent_last, mobile, email, suburb, child_first, child_last, school_year, dob, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status)
  values (left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), left(lower(trim(p->>'email')), 120), left(trim(p->>'suburb'), 60),
    left(trim(p->>'child_first'), 60), left(trim(p->>'child_last'), 60), left(p->>'school_year', 4),
    case when coalesce(p->>'dob', '') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'dob')::date end, left(p->>'medical', 300),
    cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500), 'new');
  return jsonb_build_object('ok', true, 'full', cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid));
end $$;
revoke all on function public.pass_request(jsonb) from public;
grant execute on function public.pass_request(jsonb) to anon, authenticated;
