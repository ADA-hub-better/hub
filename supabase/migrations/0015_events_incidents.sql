-- Concerts, exams and competitions: an event has groups (a routine, or an exam level),
-- each group has students with costume size, costume progress, paid and result.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'concert' check (kind in ('concert','exam','competition','workshop','other')),
  date date,
  end_date date,
  venue text,
  notes text,
  status text not null default 'upcoming' check (status in ('upcoming','done')),
  created_at timestamptz not null default now()
);
create table public.event_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  class_id uuid references public.classes(id) on delete set null,
  discipline text,
  level text,
  costume text,
  fee numeric not null default 0,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table public.event_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  group_id uuid not null references public.event_groups(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  size text,
  costume_status text not null default 'to_order' check (costume_status in ('none','to_order','ordered','arrived','handed_out')),
  paid boolean not null default false,
  result text,
  notes text,
  created_at timestamptz not null default now(),
  unique (group_id, student_id)
);
create index on public.event_groups (event_id);
create index on public.event_entries (event_id);
create index on public.event_entries (student_id);

-- Incident reports (injury, illness, behaviour, near miss). Staff write; only admins delete.
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  student_id uuid references public.students(id) on delete set null,
  family_id uuid references public.families(id) on delete set null,
  class_id uuid references public.classes(id) on delete set null,
  person text,
  kind text not null default 'injury' check (kind in ('injury','illness','behaviour','near_miss','property','other')),
  severity text not null default 'minor' check (severity in ('minor','moderate','serious')),
  what text not null,
  action text,
  parent_told boolean not null default false,
  parent_told_how text,
  witnesses text,
  follow_up text,
  status text not null default 'open' check (status in ('open','closed')),
  closed_note text,
  by uuid references public.staff(id),
  created_at timestamptz not null default now()
);
create index on public.incidents (occurred_at);

alter table public.events enable row level security;
alter table public.event_groups enable row level security;
alter table public.event_entries enable row level security;
alter table public.incidents enable row level security;
create policy staff_all on public.events for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_all on public.event_groups for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_all on public.event_entries for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_read on public.incidents for select to authenticated using (public.is_staff());
create policy staff_add on public.incidents for insert to authenticated with check (public.is_staff());
create policy staff_edit on public.incidents for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy admin_delete on public.incidents for delete to authenticated using (public.is_admin());

-- Saves: a family who was going to cancel but took an offer instead.
alter table public.checkins drop constraint checkins_kind_check;
alter table public.checkins add constraint checkins_kind_check check (kind in ('missing','new','overdue','save'));
