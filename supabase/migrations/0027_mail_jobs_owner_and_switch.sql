-- 22 Dec 2026 (Mark): family emails follow the same rule as everything else.
-- Only an owner can start one, and a scheduled one waits until an owner has switched sending on.
create or replace function public.mail_jobs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'scheduled' and old.status is distinct from 'scheduled'
     and not exists (select 1 from staff where id = new.approved_by and role = 'owner' and active) then
    raise exception 'Only an owner can send family emails.';
  end if;
  if new.status = 'sending' and old.status = 'scheduled'
     and not coalesce((select (value ->> 'send_on')::boolean from settings where key = 'ghl'), false) then
    new.status := 'scheduled'; new.started_at := old.started_at;
  end if;
  return new;
end $$;
drop trigger if exists mail_jobs_guard on public.mail_jobs;
create trigger mail_jobs_guard before update on public.mail_jobs for each row execute function public.mail_jobs_guard();
