-- Parent-facing links: re-enrolment, parent app (portal + make-up booking), online class pass
-- booking with referrals, and the class waitlist. Parents never sign in: each link carries a
-- long random token, and every public function returns only what that link is for.

create or replace function public.rand_token() returns text language sql volatile as
$$ select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') $$;
create or replace function public.syd_today() returns date language sql stable as
$$ select (now() at time zone 'Australia/Sydney')::date $$;

alter table public.families add column if not exists portal_token text unique default public.rand_token();
alter table public.families add column if not exists referral_code text unique default upper(substr(md5(gen_random_uuid()::text), 1, 6));
alter table public.families add column if not exists referred_by uuid references public.families(id) on delete set null;
update public.families set portal_token = public.rand_token() where portal_token is null;
update public.families set referral_code = upper(substr(md5(gen_random_uuid()::text), 1, 6)) where referral_code is null;

create table public.reenrol (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  round text not null default '2027',
  token text not null unique default public.rand_token(),
  status text not null default 'sent' check (status in ('sent','confirmed','changes','leaving')),
  note text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (family_id, round)
);
create table public.pass_requests (
  id uuid primary key default gen_random_uuid(),
  parent_first text not null, parent_last text, mobile text not null, email text, suburb text,
  child_first text not null, child_last text, school_year text, dob date, medical text,
  class_id uuid references public.classes(id) on delete set null,
  start_date date, source text, ref_code text,
  referrer_family_id uuid references public.families(id) on delete set null,
  note text,
  status text not null default 'new' check (status in ('new','booked','declined','waitlist')),
  family_id uuid references public.families(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  family_id uuid references public.families(id) on delete cascade,
  name text, mobile text, note text,
  status text not null default 'waiting' check (status in ('waiting','offered','accepted','declined','expired','enrolled')),
  offered_at timestamptz,
  token text not null unique default public.rand_token(),
  created_at timestamptz not null default now()
);
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_family_id uuid not null references public.families(id) on delete cascade,
  new_family_id uuid not null references public.families(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','earned','given')),
  reward text,
  created_at timestamptz not null default now(),
  unique (new_family_id)
);
create index on public.waitlist (class_id);
create index on public.pass_requests (created_at);
do $$ declare t text; begin
  foreach t in array array['reenrol','pass_requests','waitlist','referrals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- how many regular students a class has (same rule as the hub)
create or replace function public.class_regulars(p_class uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from enrolments e join students s on s.id = e.student_id
  where e.class_id = p_class and (e.end_date is null or e.end_date >= syd_today()) and s.status <> 'past'
$$;
revoke all on function public.class_regulars(uuid) from public, anon;

create or replace function public.studio_public() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('name', value->>'name', 'phone', value->>'phone', 'email', value->>'email', 'address', value->>'address', 'reward', value->>'referral_reward') from settings where key = 'studio'), '{}'::jsonb)
$$;

-- ---------- public timetable + class pass request ----------
create or replace function public.public_classes() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('studio', studio_public(), 'classes', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
    'age_group', c.age_group, 'group', a.name, 'label', a.label, 'style', p.discipline,
    'full', class_regulars(c.id) >= c.capacity) order by c.day, c.start_time), '[]'::jsonb))
  from classes c left join age_groups a on a.id = c.age_group left join programs p on p.id = c.program_id
  where c.active and c.age_group <> 'star'
$$;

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
    cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500),
    case when cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid) then 'waitlist' else 'new' end);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- parent app ----------
create or replace function public.portal_get(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'parent', f.parent_first, 'family', f.parent_first || ' ' || f.parent_last, 'referral_code', f.referral_code, 'studio', studio_public(),
    'kids', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'first', s.first, 'last', s.last, 'school_year', s.school_year, 'medical', s.medical, 'media_ok', s.media_ok, 'status', s.status,
      'classes', coalesce((select jsonb_agg(jsonb_build_object('day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'name', c.name) order by c.day, c.start_time)
        from enrolments e join classes c on c.id = e.class_id where e.student_id = s.id and (e.end_date is null or e.end_date >= syd_today())), '[]'::jsonb),
      'makeups', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'missed', m.missed_date, 'expires', m.expires_on, 'status', m.status,
        'booked', case when m.booked_class_id is not null then (select c.name || ' ' || to_char(c.start_time, 'FMHH12:MIam') from classes c where c.id = m.booked_class_id) end, 'booked_date', m.booked_date) order by m.expires_on)
        from makeups m where m.student_id = s.id and (m.status = 'owed' or (m.status = 'booked' and m.booked_date >= syd_today()))), '[]'::jsonb),
      'skills', (select jsonb_build_object('stars', count(*)) from student_skills k where k.student_id = s.id),
      'levels', coalesce((select jsonb_agg(x) from (select sk.discipline, sk.level from skills sk group by sk.discipline, sk.level
        having bool_and(exists (select 1 from student_skills k where k.student_id = s.id and k.skill_id = sk.id))) x), '[]'::jsonb),
      'shows', coalesce((select jsonb_agg(jsonb_build_object('event', ev.name, 'date', ev.date, 'venue', ev.venue, 'kind', ev.kind, 'group', g.name, 'costume', g.costume, 'size', en.size, 'fee', g.fee, 'paid', en.paid, 'result', en.result) order by ev.date)
        from event_entries en join events ev on ev.id = en.event_id join event_groups g on g.id = en.group_id where en.student_id = s.id and ev.status <> 'done'), '[]'::jsonb)
    ) order by s.first) from students s where s.family_id = f.id and s.status <> 'past'), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jsonb_build_object('ref', h.ref, 'start', h.start_date, 'end', h.end_date)) from holds h where h.family_id = f.id and h.status in ('signed','active') and h.end_date >= syd_today()), '[]'::jsonb))
  from families f where f.portal_token = p_token and length(p_token) >= 32
$$;

create or replace function public.portal_makeup_options(p_token text, p_makeup uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with m as (select m.* from makeups m join students s on s.id = m.student_id join families f on f.id = s.family_id
             where f.portal_token = p_token and length(p_token) >= 32 and m.id = p_makeup and m.status = 'owed'),
  grp as (select distinct c.age_group from enrolments e join classes c on c.id = e.class_id, m where e.student_id = m.student_id),
  days as (select d::date as d from generate_series(syd_today() + 1, least(syd_today() + 21, (select expires_on from m)), interval '1 day') d)
  select coalesce(jsonb_agg(jsonb_build_object('class_id', c.id, 'date', days.d, 'name', c.name, 'start', to_char(c.start_time, 'HH24:MI')) order by days.d, c.start_time), '[]'::jsonb)
  from days join classes c on c.day = extract(isodow from days.d)::int - 1 and c.active and c.age_group in (select age_group from grp)
  where exists (select 1 from m)
    and class_regulars(c.id) + (select count(*) from makeups b where b.booked_class_id = c.id and b.booked_date = days.d and b.status = 'booked') < c.capacity
    and not exists (select 1 from enrolments e, m where e.student_id = m.student_id and e.class_id = c.id and (e.end_date is null or e.end_date >= days.d))
$$;

create or replace function public.portal_makeup_book(p_token text, p_makeup uuid, p_class uuid, p_date date) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from jsonb_array_elements(portal_makeup_options(p_token, p_makeup)) o where (o->>'class_id')::uuid = p_class and (o->>'date')::date = p_date) then
    raise exception 'That class is no longer available. Please pick another.'; end if;
  update makeups set booked_class_id = p_class, booked_date = p_date, status = 'booked' where id = p_makeup and status = 'owed';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.portal_makeup_cancel(p_token text, p_makeup uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update makeups m set booked_class_id = null, booked_date = null, status = 'owed' from students s, families f
  where m.id = p_makeup and m.status = 'booked' and m.booked_date > syd_today() and s.id = m.student_id and f.id = s.family_id and f.portal_token = p_token and length(p_token) >= 32;
  if not found then raise exception 'This make-up can no longer be changed online. Please call us.'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.portal_update(p_token text, p_student uuid, p_medical text, p_media_ok boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  select f.id into fid from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student;
  if fid is null then raise exception 'Link not valid.'; end if;
  update students set medical = nullif(left(trim(coalesce(p_medical, '')), 500), ''), media_ok = coalesce(p_media_ok, media_ok) where id = p_student;
  insert into notes (family_id, body) values (fid, 'Parent updated medical / photo details in the parent app.');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.portal_message(p_token text, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32;
  if f.id is null then raise exception 'Link not valid.'; end if;
  if length(trim(coalesce(p_text, ''))) < 2 then raise exception 'Please write a message.'; end if;
  if (select count(*) from tasks where family_id = f.id and title like 'Message from the parent app%' and created_at > now() - interval '1 day') >= 5 then raise exception 'Thanks, we have your messages. We will reply soon.'; end if;
  insert into tasks (title, due, family_id) values ('Message from the parent app: ' || left(trim(p_text), 900), syd_today(), f.id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- re-enrolment ----------
create or replace function public.enrol_get(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('round', r.round, 'status', r.status, 'note', r.note, 'parent', f.parent_first, 'studio', studio_public(),
    'kids', coalesce((select jsonb_agg(jsonb_build_object('first', s.first, 'classes', coalesce((select jsonb_agg(jsonb_build_object('day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'name', c.name) order by c.day, c.start_time)
      from enrolments e join classes c on c.id = e.class_id where e.student_id = s.id and (e.end_date is null or e.end_date >= syd_today())), '[]'::jsonb)) order by s.first)
      from students s where s.family_id = f.id and s.status in ('active','hold','cancelling')), '[]'::jsonb))
  from reenrol r join families f on f.id = r.family_id where r.token = p_token and length(p_token) >= 32
$$;
create or replace function public.enrol_submit(p_token text, p_choice text, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r reenrol;
begin
  if p_choice not in ('confirmed','changes','leaving') then raise exception 'Please choose an option.'; end if;
  update reenrol set status = p_choice, note = nullif(left(trim(coalesce(p_note, '')), 1000), ''), responded_at = now() where token = p_token and length(p_token) >= 32 returning * into r;
  if r.id is null then raise exception 'This link is not working. Please call us.'; end if;
  if p_choice <> 'confirmed' then insert into tasks (title, due, family_id) values ('Re-enrolment ' || r.round || ': ' || case when p_choice = 'changes' then 'wants changes' else 'not returning' end || coalesce(' - ' || r.note, ''), syd_today(), r.family_id); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- waitlist offers ----------
create or replace function public.spot_get(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', coalesce(s.first, w.name), 'class', c.name, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'status', w.status,
    'expired', w.status = 'offered' and w.offered_at < now() - interval '48 hours', 'studio', studio_public())
  from waitlist w join classes c on c.id = w.class_id left join students s on s.id = w.student_id where w.token = p_token and length(p_token) >= 32
$$;
create or replace function public.spot_answer(p_token text, p_yes boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare w waitlist; cname text;
begin
  update waitlist set status = case when p_yes then 'accepted' else 'declined' end
  where token = p_token and length(p_token) >= 32 and status = 'offered' and offered_at > now() - interval '48 hours' returning * into w;
  if w.id is null then raise exception 'This offer has expired. Please call us and we will check for another spot.'; end if;
  select name || ' ' || to_char(start_time, 'FMHH12:MIam') into cname from classes where id = w.class_id;
  insert into tasks (title, due, family_id) values ('Waitlist: ' || coalesce(w.name, 'family') || case when p_yes then ' accepted a spot in ' else ' said no to ' end || cname || case when p_yes then '. Enrol them.' else '. Offer the next person.' end, syd_today(), w.family_id);
  return jsonb_build_object('ok', true);
end $$;

-- who may call what: parents (anon) only the link functions; helpers stay private
do $$ declare f text; begin
  foreach f in array array['studio_public()','public_classes()','pass_request(jsonb)','portal_get(text)','portal_makeup_options(text,uuid)','portal_makeup_book(text,uuid,uuid,date)',
    'portal_makeup_cancel(text,uuid)','portal_update(text,uuid,text,boolean)','portal_message(text,text)','enrol_get(text)','enrol_submit(text,text,text)','spot_get(text)','spot_answer(text,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
end $$;
revoke all on function public.rand_token() from public, anon;
grant execute on function public.rand_token() to authenticated;
