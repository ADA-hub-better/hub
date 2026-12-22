-- 22 Dec 2026 (Mark): the event builder. Pick the kind (holiday camp, workshop, concert, demo day, party, Parents' Night Out), say what it is,
-- and the hub drafts the whole pack: the public page with booking and Stripe payment, the family messages, the flyer, the family email,
-- social post text, the TV slide and the staff run sheet. The whole event goes to an owner for one approval before anything goes live.
alter table public.events drop constraint if exists events_kind_check;
alter table public.events add constraint events_kind_check check (kind in ('concert','exam','competition','workshop','other','camp','demo','party','pno'));
alter table public.events
  add column if not exists slug text unique,
  add column if not exists pack text not null default 'none' check (pack in ('none','draft','review','live','closed')),
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists preview_token text default encode(gen_random_bytes(12), 'hex'),
  add column if not exists approved_by uuid references public.staff(id),
  add column if not exists approved_at timestamptz,
  add column if not exists published_at timestamptz;
alter table public.event_groups
  add column if not exists date date,
  add column if not exists start_time time,
  add column if not exists end_time time,
  add column if not exists capacity int;

-- online bookings from the public page: one row per child per session; paid by Stripe (or at the studio when payment isn't on)
create table if not exists public.event_bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null,                                  -- one booking (a parent's basket) shares a ref
  event_id uuid not null references public.events(id) on delete cascade,
  group_id uuid not null references public.event_groups(id) on delete cascade,
  family_id uuid references public.families(id) on delete set null,
  student_id uuid references public.students(id) on delete set null,
  parent_first text, parent_last text, mobile text, email text,
  child_first text, child_last text, child_age int, medical text, photo_ok boolean,
  amount numeric(10,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','paid','pay_at_studio','cancelled')),
  stripe_session text, paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_bookings_ref on public.event_bookings (ref);
create index if not exists event_bookings_group on public.event_bookings (group_id);
alter table public.event_bookings enable row level security;
drop policy if exists staff_all on public.event_bookings;
create policy staff_all on public.event_bookings for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- only an owner (or a role an owner gave Approve for Shows & exams) puts an event pack live
create or replace function public.events_pack_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.pack = 'live' and (tg_op = 'INSERT' or old.pack is distinct from 'live') and not public.can_approve('events') then
    raise exception 'Only an owner can approve an event and put it live.';
  end if;
  return new;
end $$;
drop trigger if exists events_pack_guard on public.events;
create trigger events_pack_guard before insert or update on public.events for each row execute function public.events_pack_guard();

-- the public page: a live event (or any event, with its private preview link) and its sessions with places left
create or replace function public.event_public(p_slug text, p_preview text default null) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'kind', e.kind, 'date', e.date, 'end_date', e.end_date, 'venue', e.venue, 'details', e.details, 'live', e.pack = 'live',
    'studio', studio_public(), 'pay', coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'date', g.date, 'start', to_char(g.start_time, 'HH24:MI'), 'end', to_char(g.end_time, 'HH24:MI'),
        'fee', g.fee, 'left', case when g.capacity is null then null else greatest(0, g.capacity
          - (select count(*) from event_bookings b where b.group_id = g.id and b.status in ('paid','pay_at_studio','pending') and (b.status <> 'pending' or b.created_at > now() - interval '30 minutes'))
          - (select count(*) from event_entries en where en.group_id = g.id and not exists (select 1 from event_bookings b2 where b2.group_id = g.id and b2.student_id = en.student_id))) end)
      order by g.date nulls last, g.start_time, g.sort) from event_groups g where g.event_id = e.id and (g.date is null or g.date >= syd_today())), '[]'::jsonb))
  from events e where e.slug = p_slug and (e.pack = 'live' or (p_preview is not null and e.preview_token = p_preview))
$$;
grant execute on function public.event_public(text, text) to anon, authenticated;

-- a booking from the public page: checked, rate-limited and capped; families matched by mobile, new ones saved as leads
create or replace function public.event_book(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare e events; mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); r text := upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8));
  fam uuid; kid jsonb; sid uuid; gid text; g event_groups; tot numeric := 0; n int := 0; pay boolean; left_ int;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true, 'ref', r, 'total', 0); end if; -- spam trap
  select * into e from events where slug = p->>'slug' and pack = 'live';
  if e.id is null then raise exception 'Bookings for this event aren''t open.'; end if;
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or coalesce(p->>'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please fill in your name, mobile and email.'; end if;
  if jsonb_array_length(coalesce(p->'kids', '[]'::jsonb)) < 1 or jsonb_array_length(coalesce(p->'sessions', '[]'::jsonb)) < 1 then raise exception 'Pick at least one child and one day.'; end if;
  if (select count(distinct ref) from event_bookings where regexp_replace(mobile, '\D', '', 'g') = mob and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from event_bookings where created_at > now() - interval '1 hour') >= 200 then raise exception 'Too many bookings at once. Please call us.'; end if;
  pay := coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false);
  select id into fam from families where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 9) = right(mob, 9) limit 1;
  if fam is null then
    insert into families (parent_first, parent_last, mobile, email, source, status) values (left(trim(p->>'parent_first'), 60), left(trim(coalesce(p->>'parent_last', '')), 60), left(p->>'mobile', 20), left(lower(trim(p->>'email')), 120), left('Event: ' || e.name, 80), 'lead') returning id into fam;
  end if;
  for kid in select * from jsonb_array_elements(p->'kids') loop
    if length(trim(coalesce(kid->>'first', ''))) < 1 then continue; end if;
    select id into sid from students where family_id = fam and lower(first) = lower(trim(kid->>'first')) limit 1;
    if sid is null then insert into students (family_id, first, last, medical, media_ok, status) values (fam, left(trim(kid->>'first'), 60), left(coalesce(nullif(trim(kid->>'last'), ''), trim(coalesce(p->>'parent_last', ''))), 60), left(kid->>'medical', 300), coalesce((kid->>'photo_ok')::boolean, true), 'past') returning id into sid; end if;
    for gid in select jsonb_array_elements_text(p->'sessions') loop
      select * into g from event_groups where id = gid::uuid and event_id = e.id;
      if g.id is null then continue; end if;
      if g.capacity is not null then
        select (s->>'left')::int into left_ from jsonb_array_elements(event_public(e.slug)->'sessions') s where s->>'id' = g.id::text;
        if coalesce(left_, 0) < 1 then raise exception '% is full. Please pick another day.', g.name; end if;
      end if;
      if exists (select 1 from event_bookings where group_id = g.id and student_id = sid and status in ('paid','pay_at_studio')) then continue; end if;
      insert into event_bookings (ref, event_id, group_id, family_id, student_id, parent_first, parent_last, mobile, email, child_first, child_last, child_age, medical, photo_ok, amount, status)
      values (r, e.id, g.id, fam, sid, left(trim(p->>'parent_first'), 60), left(trim(coalesce(p->>'parent_last', '')), 60), left(p->>'mobile', 20), left(lower(trim(p->>'email')), 120),
        left(trim(kid->>'first'), 60), left(trim(coalesce(kid->>'last', '')), 60), nullif(kid->>'age', '')::int, left(kid->>'medical', 300), coalesce((kid->>'photo_ok')::boolean, true), g.fee,
        case when pay and g.fee > 0 then 'pending' else 'pay_at_studio' end);
      if not (pay and g.fee > 0) then insert into event_entries (event_id, group_id, student_id, costume_status) values (e.id, g.id, sid, 'none') on conflict do nothing; end if;
      tot := tot + g.fee; n := n + 1;
    end loop;
  end loop;
  if n = 0 then raise exception 'Those days are already booked.'; end if;
  return jsonb_build_object('ok', true, 'ref', r, 'total', tot, 'count', n, 'pay', pay and tot > 0);
end $$;
grant execute on function public.event_book(jsonb) to anon, authenticated;

-- after Stripe confirms payment (the pay function, server only): mark the booking paid and put the children on the event
create or replace function public.event_paid(p_ref text, p_session text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update event_bookings set status = 'paid', paid_at = now(), stripe_session = p_session where ref = p_ref and status = 'pending';
  get diagnostics n = row_count;
  insert into event_entries (event_id, group_id, student_id, costume_status, paid)
    select event_id, group_id, student_id, 'none', true from event_bookings where ref = p_ref and status = 'paid' and student_id is not null
    on conflict (group_id, student_id) do update set paid = true;
  return n;
end $$;
revoke all on function public.event_paid(text, text) from public, anon, authenticated;
grant execute on function public.event_paid(text, text) to service_role;

-- a workflow made for one event only fires for that event
alter table public.workflows add column if not exists event_id uuid references public.events(id) on delete cascade;

-- only an owner switches card payments on or off
create or replace function public.settings_stripe_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.key = 'stripe' and not public.is_owner() then raise exception 'Only an owner can change card payments.'; end if;
  return new;
end $$;
drop trigger if exists settings_stripe_guard on public.settings;
create trigger settings_stripe_guard before insert or update on public.settings for each row execute function public.settings_stripe_guard();
