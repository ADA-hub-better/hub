-- GoHighLevel: a read-only copy of Ascendance's GHL contacts, pulled by the "ghl" edge function
-- (token in the Supabase secret GHL_TOKEN, never in this repo). Staff can read it; only the function writes it.
create table public.ghl_contacts (
  id text primary key,
  name text,
  phone text,
  mobile9 text,
  email text,
  tags text[] not null default '{}',
  source text,
  added_at timestamptz,
  pulled_at timestamptz not null default now()
);
create index on public.ghl_contacts (mobile9);
create index on public.ghl_contacts (added_at desc);
alter table public.ghl_contacts enable row level security;
create policy staff_read on public.ghl_contacts for select to authenticated using (public.is_staff());
