-- 31 Dec 2026 (Tate): nobody can be rostered while they are on leave or not available. Both come from Deputy into deputy_away.
-- Two checks: the moment a shift is saved on the screen, and again when the week is submitted or approved (leave can be approved after someone was rostered).
-- Days gone by are left alone, so sick leave entered later doesn't lock a week. Checked by tests/features/roster-db.test.mjs.

-- when a row was last seen in Deputy: the function puts new rows in first, then takes out the ones that are gone
alter table public.deputy_away add column seen timestamptz not null default now();

create or replace function private.roster_away(p_staff uuid, p_date date, p_from time, p_to time) returns text language sql stable set search_path = public as $$
  select case kind when 'leave' then 'is on leave' else 'isn''t available' end from deputy_away
  where staff_id = p_staff and date = p_date and p_date >= syd_today() and (start_time is null or (start_time < p_to and p_from < end_time)) order by kind limit 1
$$;
revoke all on function private.roster_away(uuid, date, time, time) from public, anon, authenticated;

-- Making a shift someone already has shorter is allowed, so a clash can be fixed. The clock-in tablet's own functions aren't stopped here: that person is standing at the desk.
create or replace function public.shifts_away() returns trigger language plpgsql set search_path = public as $$
declare o shifts; a text;
begin
  if current_user <> 'authenticated' or new.removing then return new; end if;
  if tg_op = 'UPDATE' then o := old; elsif new.replaces is not null then select * into o from shifts where id = new.replaces; end if;
  if o.staff_id = new.staff_id and o.date = new.date and new.start_time >= o.start_time and new.end_time <= o.end_time then return new; end if;
  select case kind when 'leave' then 'is on leave' else 'isn''t available' end into a from deputy_away -- whoever may save a shift may read this table
    where staff_id = new.staff_id and date = new.date and new.date >= syd_today() and (start_time is null or (start_time < new.end_time and new.start_time < end_time)) order by kind limit 1;
  if a is not null then raise exception '% % on %', (select name from staff where id = new.staff_id), a, to_char(new.date, 'FMDy FMDD FMMon'); end if;
  return new;
end $$;
revoke all on function public.shifts_away() from public, anon;
create trigger shifts_away before insert or update on public.shifts for each row execute function public.shifts_away();

do $$ declare d text := pg_get_functiondef('private.roster_errors(date,date)'::regprocedure); n text; begin
  n := replace(d, 'union select date, who || '' isn''''t on the roster list any more'' from x where not ok', 'union select date, who || '' isn''''t on the roster list any more'' from x where not ok
    union select date, who || '' '' || private.roster_away(staff_id, date, start_time, end_time) || '' on '' || to_char(date, ''FMDy FMDD FMMon'') from x where private.roster_away(staff_id, date, start_time, end_time) is not null');
  if n = d then raise exception 'roster_errors: place not found'; end if; execute n; end $$;
