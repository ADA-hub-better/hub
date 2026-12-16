-- Keep in touch: one row each time staff contact a family about missed classes,
-- their first weeks, or an overdue payment. Hides the family from that list for a while.
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  kind text not null check (kind in ('missing','new','overdue')),
  step text,
  outcome text,
  note text,
  by uuid references public.staff(id),
  created_at timestamptz not null default now()
);
create index on public.checkins (family_id);
create index on public.checkins (created_at);
alter table public.checkins enable row level security;
create policy staff_all on public.checkins for all to authenticated using (public.is_staff()) with check (public.is_staff());
