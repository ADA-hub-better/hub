-- EFC class bookings (read only copy, last few weeks) so the hub can see which class each child really goes to,
-- and a link from each hub student to their EFC member record.
create table if not exists public.efc_bookings (
  id text primary key,            -- EFC booking id (or member|date|session when EFC gives none)
  member_id text not null,
  date date not null,
  session_id text,
  name text,
  start_time text,
  end_time text,
  status text,
  attended boolean not null default false,
  pulled_at timestamptz not null default now()
);
create index if not exists efc_bookings_member on public.efc_bookings (member_id);
alter table public.efc_bookings enable row level security;
create policy staff_read on public.efc_bookings for select to authenticated using (public.is_staff());

alter table public.students add column if not exists efc_id text;
create index if not exists students_efc on public.students (efc_id);
