-- Staff roster and hours, birthday parties, and shop / uniform stock.

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists shifts_date on public.shifts (date);

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists time_entries_in on public.time_entries (clock_in);

create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  family_id uuid references public.families(id) on delete set null,
  contact_name text not null,
  mobile text, email text,
  child_name text, child_age int,
  date date, start_time time,
  package text, guests int, room text,
  total numeric(10,2), deposit numeric(10,2),
  deposit_paid boolean not null default false,
  paid boolean not null default false,
  status text not null default 'enquiry' check (status in ('enquiry','booked','done','cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Uniform',
  size text,
  price numeric(10,2) not null default 0,
  stock int not null default 0,
  low_at int not null default 2,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  change int not null,
  reason text not null default 'sale' check (reason in ('sale','restock','adjust','costume')),
  family_id uuid references public.families(id) on delete set null,
  note text,
  by uuid references public.staff(id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists stock_moves_at on public.stock_moves (at);

-- keep products.stock in step with every movement
create or replace function public.stock_apply() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update products set stock = stock + new.change where id = new.product_id;
  elsif tg_op = 'DELETE' then update products set stock = stock - old.change where id = old.product_id; end if;
  return null;
end $$;
revoke all on function public.stock_apply() from public, anon, authenticated;
drop trigger if exists stock_apply on public.stock_moves;
create trigger stock_apply after insert or delete on public.stock_moves for each row execute function public.stock_apply();

alter table public.shifts enable row level security;
alter table public.time_entries enable row level security;
alter table public.parties enable row level security;
alter table public.products enable row level security;
alter table public.stock_moves enable row level security;

-- roster: everyone sees it, owners and admins change it
create policy staff_read on public.shifts for select to authenticated using (public.is_staff());
create policy admin_write on public.shifts for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- hours: staff clock themselves in and out, owners and admins see and fix everyone's
create policy own_or_admin on public.time_entries for select to authenticated using (public.is_admin() or staff_id = public.my_staff_id());
create policy own_insert on public.time_entries for insert to authenticated with check (public.is_admin() or staff_id = public.my_staff_id());
create policy own_update on public.time_entries for update to authenticated using (public.is_admin() or staff_id = public.my_staff_id()) with check (public.is_admin() or staff_id = public.my_staff_id());
create policy admin_delete on public.time_entries for delete to authenticated using (public.is_admin());
-- parties and stock: front desk work, any staff
create policy staff_all on public.parties for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_read on public.products for select to authenticated using (public.is_staff());
create policy admin_write on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy staff_all on public.stock_moves for all to authenticated using (public.is_staff()) with check (public.is_staff());
