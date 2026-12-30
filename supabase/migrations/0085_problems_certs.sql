-- Report a problem, and staff certificates, 30 Dec 2026 (Tate). Checked by tests/features/problems.test.mjs.
-- perm_defaults() has to match PERMS in site/app.js; tests/security/db.test.mjs checks that.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"settings.privacy":"w--"', '"settings.privacy":"w--", "settings.certs":"w--", "problems.report":"www", "problems.handle":"w--"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- 1. What went wrong or could be better. The person who sent it sees it and the reply; managers see them all. Closed, never deleted.
create table public.problems (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('classes', 'desk', 'families', 'hub', 'studio', 'idea', 'other')),
  happened_on date,
  what text not null check (length(btrim(what)) between 1 and 6000),
  better text check (length(better) <= 4000),
  link text check (link ~* '^https?://' and length(link) <= 2000),
  by uuid not null default public.my_staff_id() references public.staff(id),
  status text not null default 'new' check (status in ('new', 'looking', 'training', 'fixed', 'closed')),
  reply text check (length(reply) <= 4000),
  reply_by uuid references public.staff(id),
  reply_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.problems enable row level security;
create policy perm_read on public.problems for select to authenticated using ((select can_do('problems.handle', 'read')) or ((select is_staff()) and by = (select my_staff_id())));
create policy perm_insert on public.problems for insert to authenticated with check ((select can_do('problems.report', 'write')) and by = (select my_staff_id()) and status = 'new' and reply is null and reply_by is null and reply_at is null);
create policy perm_update on public.problems for update to authenticated using ((select can_do('problems.handle', 'write'))) with check ((select can_do('problems.handle', 'write')));
-- a reply never changes what was reported, and is always in the name of whoever wrote it
create function public.problems_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if to_jsonb(new) - '{status,reply,reply_by,reply_at}'::text[] is distinct from to_jsonb(old) - '{status,reply,reply_by,reply_at}'::text[] then
    raise exception 'A report can''t be changed once it is sent. Reply to it instead.'; end if;
  if new.reply is distinct from old.reply then
    new.reply_by := case when new.reply is null then null else my_staff_id() end; new.reply_at := case when new.reply is null then null else now() end;
  else new.reply_by := old.reply_by; new.reply_at := old.reply_at; end if;
  return new;
end $$;
revoke all on function public.problems_guard() from public, anon;
create trigger problems_guard before update on public.problems for each row execute function public.problems_guard();

-- 2. Kept apart from the staff table, which all staff can read: each person sees only their own
create table public.staff_certs (
  staff_id uuid primary key references public.staff(id) on delete cascade,
  wwcc_no text check (length(wwcc_no) <= 40),
  wwcc_expiry date,
  wwcc_checked date,
  first_aid_expiry date,
  cpr_expiry date
);
alter table public.staff_certs enable row level security;
create policy perm_read on public.staff_certs for select to authenticated using ((select can_do('settings.certs', 'read')) or ((select is_staff()) and staff_id = (select my_staff_id())));
create policy perm_insert on public.staff_certs for insert to authenticated with check ((select can_do('settings.certs', 'write')));
create policy perm_update on public.staff_certs for update to authenticated using ((select can_do('settings.certs', 'write'))) with check ((select can_do('settings.certs', 'write')));
revoke all on public.problems, public.staff_certs from anon;
