-- EFC Aquila: a read-only copy of Ascendance's enrolled members, pulled by the "efc" edge function
-- (key in the Supabase secret EFC_KEY, never in this repo). Staff can read it; only the function writes it.
create table public.efc_members (
  id text primary key,
  reference text,
  student text,
  age int,
  parent text,
  mobile text,
  mobile9 text,
  email text,
  groups text,
  last_attended date,
  month_classes int,
  total_classes int,
  next_invoice date,
  next_amount numeric(10,2),
  overdue numeric(10,2) not null default 0,
  enrolled_on date,
  pulled_at timestamptz not null default now()
);
create index on public.efc_members (mobile9);
alter table public.efc_members enable row level security;
create policy staff_read on public.efc_members for select to authenticated using (public.is_staff());
