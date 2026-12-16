-- Ascendance Hub: core schema (public schema, staff-only via RLS)
create extension if not exists pgcrypto;

-- ---------- staff & access ----------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  name text not null,
  role text not null default 'teacher' check (role in ('owner','admin','desk','teacher')),
  mobile text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active and role in ('owner','admin'))
$$;

create or replace function public.my_staff_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from staff where user_id = auth.uid() and active limit 1
$$;

-- Links the signed-in login to the staff row with the same email.
-- If there are no staff at all yet, the first person to sign in becomes the owner.
create or replace function public.link_me(p_name text default null) returns staff
language plpgsql security definer set search_path = public as $$
declare me staff; em text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or em is null then raise exception 'not signed in'; end if;
  select * into me from staff where user_id = auth.uid();
  if found then return me; end if;
  update staff set user_id = auth.uid() where lower(email) = em and user_id is null returning * into me;
  if found then return me; end if;
  if not exists (select 1 from staff) then
    insert into staff (user_id, email, name, role)
    values (auth.uid(), em, coalesce(nullif(p_name,''), split_part(em,'@',1)), 'owner') returning * into me;
    return me;
  end if;
  return null;
end $$;

-- ---------- studio set-up ----------
create table public.settings (key text primary key, value jsonb not null);

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  discipline text not null check (discipline in ('dance','acro','circus','aerial','mixed')),
  stream text not null default 'recreational' check (stream in ('recreational','competition','school-readiness')),
  colour text not null default '#7a8199',
  active boolean not null default true,
  sort int not null default 0
);

create table public.age_groups (
  id text primary key,
  name text not null,
  label text not null,
  sort int not null default 0
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.programs(id),
  age_group text references public.age_groups(id),
  name text not null,
  day smallint not null check (day between 0 and 6), -- 0 = Monday
  start_time time not null,
  end_time time not null,
  room text,
  teacher_id uuid references public.staff(id),
  capacity int not null default 12,
  active boolean not null default true
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  classes_per_week int, -- null = unlimited
  weekly_price numeric(8,2) not null,
  active boolean not null default true,
  sort int not null default 0
);

-- ---------- families & students ----------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  parent_first text not null,
  parent_last text not null,
  email text,
  mobile text,
  mobile2 text,
  suburb text,
  source text,
  notes text,
  status text not null default 'lead' check (status in ('lead','trial','active','past')),
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  first text not null,
  last text not null,
  dob date,
  school_year text, -- 'Pre', 'K', '1' .. '12'
  medical text,
  media_ok boolean not null default true,
  status text not null default 'trial' check (status in ('trial','active','hold','cancelling','past')),
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid references public.plans(id),
  start_date date not null default current_date,
  end_date date,
  status text not null default 'active' check (status in ('active','hold','cancelling','ended')),
  created_at timestamptz not null default now()
);

create table public.enrolments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  date date not null,
  status text not null check (status in ('present','absent','makeup','trial')),
  at timestamptz not null default now(),
  by uuid references public.staff(id),
  unique (student_id, class_id, date)
);

create table public.makeups (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  missed_class_id uuid references public.classes(id),
  missed_date date not null,
  booked_class_id uuid references public.classes(id),
  booked_date date,
  status text not null default 'owed' check (status in ('owed','booked','used','expired')),
  expires_on date not null,
  created_at timestamptz not null default now()
);

create table public.trials (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  first_class_id uuid references public.classes(id),
  pass_start date not null,
  pass_end date not null,
  status text not null default 'booked' check (status in ('booked','attended','no_show','joined','not_joining')),
  outcome_note text,
  follow_up_on date,
  created_by uuid references public.staff(id),
  created_at timestamptz not null default now()
);

-- ---------- holds, cancellations, membership changes ----------
create sequence public.hold_ref_seq;
create sequence public.cancel_ref_seq;
create sequence public.change_ref_seq;

create table public.holds (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default 'HLD-' || lpad(nextval('public.hold_ref_seq')::text, 4, '0'),
  family_id uuid not null references public.families(id),
  student_ids uuid[] not null,
  reason text not null check (reason in ('travel','medical','other')),
  reason_note text,
  start_date date not null,
  end_date date not null,
  cert_needed boolean not null default false,
  status text not null default 'sent' check (status in ('sent','signed','active','ended','withdrawn')),
  taken_by uuid references public.staff(id),
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);

create table public.cancellations (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default 'CX-' || lpad(nextval('public.cancel_ref_seq')::text, 4, '0'),
  family_id uuid not null references public.families(id),
  student_ids uuid[] not null,
  reason text not null,
  reason_note text,
  notice_start date not null,
  last_payment date not null,
  last_class date not null,
  status text not null default 'sent' check (status in ('sent','signed','done','withdrawn')),
  taken_by uuid references public.staff(id),
  created_at timestamptz not null default now()
);

create table public.changes (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default 'MC-' || lpad(nextval('public.change_ref_seq')::text, 4, '0'),
  family_id uuid not null references public.families(id),
  student_id uuid not null references public.students(id),
  from_plan uuid references public.plans(id),
  to_plan uuid not null references public.plans(id),
  effective date not null,
  status text not null default 'sent' check (status in ('sent','signed','done','withdrawn')),
  taken_by uuid references public.staff(id),
  created_at timestamptz not null default now()
);

create table public.sign_requests (
  id uuid primary key default gen_random_uuid(),
  token text unique not null default encode(gen_random_bytes(18), 'hex'),
  kind text not null check (kind in ('hold','cancel','change')),
  record_id uuid not null,
  family_id uuid not null references public.families(id),
  title text not null,
  lines jsonb not null,           -- [[label, value], ...] shown on the signing page
  terms text not null,
  status text not null default 'open' check (status in ('open','signed','void')),
  signed_name text,
  signature text,                 -- PNG data URL
  signed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- progress ----------
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  discipline text not null,
  level text not null,
  name text not null,
  sort int not null default 0
);

create table public.student_skills (
  student_id uuid not null references public.students(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  achieved_on date not null default current_date,
  by uuid references public.staff(id),
  primary key (student_id, skill_id)
);

-- ---------- messages & automations ----------
create table public.automations (
  key text primary key,
  flow text not null,
  name text not null,
  description text not null,
  channel text not null check (channel in ('sms','email')),
  audience text not null default 'family' check (audience in ('family','staff')),
  mode text not null default 'record' check (mode in ('off','record','send')),
  subject text,
  body text not null,
  approved_by uuid references public.staff(id),
  approved_at timestamptz,
  sort int not null default 0
);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  automation text references public.automations(key),
  family_id uuid references public.families(id) on delete set null,
  channel text not null check (channel in ('sms','email')),
  to_name text,
  to_addr text,
  subject text,
  body text not null,
  status text not null check (status in ('recorded','queued','sent','skipped')),
  related text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_by uuid references public.staff(id)
);

-- ---------- work & history ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  due date not null default current_date,
  family_id uuid references public.families(id) on delete cascade,
  assigned_to uuid references public.staff(id),
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid references public.staff(id),
  created_at timestamptz not null default now()
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  body text not null,
  by uuid references public.staff(id),
  created_at timestamptz not null default now()
);

create table public.audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by uuid default public.my_staff_id(),
  action text not null,
  detail jsonb
);

-- ---------- indexes ----------
create index on public.students (family_id);
create index on public.enrolments (class_id) where end_date is null;
create index on public.enrolments (student_id);
create index on public.attendance (date);
create index on public.trials (pass_start);
create index on public.outbox (status, created_at desc);
create index on public.makeups (status);
create index on public.notes (family_id);

-- ---------- RLS ----------
do $$
declare t text;
begin
  foreach t in array array['programs','age_groups','classes','plans','families','students','memberships','enrolments',
    'attendance','makeups','trials','holds','cancellations','changes','sign_requests','skills','student_skills',
    'outbox','tasks','notes','audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
  foreach t in array array['staff','settings','automations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy staff_read on public.%I for select to authenticated using (public.is_staff())', t);
    execute format('create policy admin_write on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- ---------- public signing page ----------
create or replace function public.sign_get(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', r.title, 'lines', r.lines, 'terms', r.terms, 'status', r.status,
    'signed_name', r.signed_name, 'signed_at', r.signed_at, 'ref', coalesce(h.ref, c.ref, m.ref),
    'parent', f.parent_first || ' ' || f.parent_last,
    'studio', (select value from settings where key = 'studio'))
  from sign_requests r join families f on f.id = r.family_id
  left join holds h on r.kind = 'hold' and h.id = r.record_id
  left join cancellations c on r.kind = 'cancel' and c.id = r.record_id
  left join changes m on r.kind = 'change' and m.id = r.record_id
  where r.token = p_token and length(p_token) >= 24
$$;

create or replace function public.sign_submit(p_token text, p_name text, p_signature text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r sign_requests;
begin
  if coalesce(trim(p_name),'') = '' or coalesce(p_signature,'') not like 'data:image/png;base64,%' or length(p_signature) > 400000 then
    raise exception 'name and signature needed';
  end if;
  update sign_requests set status = 'signed', signed_name = trim(p_name), signature = p_signature, signed_at = now()
   where token = p_token and length(p_token) >= 24 and status = 'open' returning * into r;
  if not found then raise exception 'this link has already been used or is no longer valid'; end if;
  if r.kind = 'hold' then update holds set status = 'signed' where id = r.record_id and status = 'sent';
  elsif r.kind = 'cancel' then update cancellations set status = 'signed' where id = r.record_id and status = 'sent';
  else update changes set status = 'signed' where id = r.record_id and status = 'sent';
  end if;
  insert into audit (by, action, detail) values (null, 'signed', jsonb_build_object('kind', r.kind, 'record', r.record_id, 'name', r.signed_name));
  return jsonb_build_object('ok', true, 'signed_at', r.signed_at);
end $$;

revoke all on function public.sign_get(text), public.sign_submit(text,text,text) from public;
grant execute on function public.sign_get(text), public.sign_submit(text,text,text) to anon, authenticated;
revoke all on function public.link_me(text) from public, anon;
grant execute on function public.link_me(text) to authenticated;
grant usage on sequence public.hold_ref_seq, public.cancel_ref_seq, public.change_ref_seq to authenticated;
