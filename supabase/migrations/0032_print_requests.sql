-- 22 Dec 2026 (Mark): print requests. Managers ask, owners approve, then it's ordered on Officeworks; every request kept on record.
create table if not exists public.print_requests (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default 'PR-' || lpad((floor(random() * 90000) + 10000)::text, 5, '0'),
  title text not null,
  details text,
  qty text,
  size text,
  link text,
  needed_by date,
  est_cost numeric(10,2),
  status text not null default 'requested' check (status in ('requested','approved','declined','ordered','received','cancelled')),
  requested_by uuid references public.staff(id) default public.my_staff_id(),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.staff(id),
  decided_at timestamptz,
  decision_note text,
  ordered_by uuid references public.staff(id),
  ordered_at timestamptz,
  order_no text,
  cost numeric(10,2),
  received_at timestamptz
);
alter table public.print_requests enable row level security;
drop policy if exists staff_all on public.print_requests;
create policy staff_all on public.print_requests for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- approving or declining is the owners' call (or a role an owner gave Approve for print requests)
create or replace function public.prints_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if old.status = 'requested' and new.status in ('approved', 'declined') and not public.can_approve('prints') then
    raise exception 'Only an owner can approve or decline a print request.';
  end if;
  if old.status = 'requested' and new.status in ('ordered', 'received') then raise exception 'It needs approving before it is ordered.'; end if;
  return new;
end $$;
drop trigger if exists prints_guard on public.print_requests;
create trigger prints_guard before update on public.print_requests for each row execute function public.prints_guard();
