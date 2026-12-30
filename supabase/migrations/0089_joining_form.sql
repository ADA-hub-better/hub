-- Joining form fixes, 31 Dec 2026 (Tate): dates of birth that can be right, and a shorter link.
-- A date of birth can't be in the future, 31 Dec 2026. The forms say so as it is typed (dobBad in site/app.js); this stops one getting in any other way.
-- One saved before this stays as it is until someone changes it.
create or replace function public.students_dob_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.dob is not null and (tg_op = 'INSERT' or new.dob is distinct from old.dob) and (new.dob > syd_today() or new.dob < syd_today() - 36525) then
    raise exception 'Please check the date of birth.'; end if;
  return new;
end $$;
drop trigger if exists students_dob_guard on public.students;
create trigger students_dob_guard before insert or update of dob on public.students for each row execute function public.students_dob_guard();
revoke all on function public.students_dob_guard() from public, anon, authenticated;

-- A shorter joining form link, the same way as the class pass one (0065): /j/ and 12 letters or numbers, 60 random bits (site/_redirects sends it to /join/?t=...).
-- Links already sent keep working.
create or replace function public.join_code() returns text language sql volatile security definer set search_path = public as $$ select private.pass_code() $$;
revoke all on function public.join_code() from public, anon; grant execute on function public.join_code() to authenticated, service_role;
alter table public.joins alter column token set default public.join_code();
do $$ declare f text; d text; n text; begin
  foreach f in array array['join_get(text,boolean)', 'join_draft(text,jsonb,integer)', 'join_submit(text,jsonb,text,text)'] loop
    d := pg_get_functiondef(('public.' || f)::regprocedure); n := replace(d, 'length(p_token) >= 32', 'length(p_token) >= 12');
    if n = d then raise exception '% : place not found', f; end if; execute n; end loop; end $$;
do $$ declare d text; n text; begin -- the recommendation follow-up messages too
  d := pg_get_functiondef('public.rec_follow_up(timestamptz)'::regprocedure); n := replace(d, '/join/?t=', '/j/'); if n = d then raise exception 'rec_follow_up: place not found'; end if; execute n; end $$;
do $$ declare d text; n text; begin -- a form staff make gets its code from the guard, not the default
  d := pg_get_functiondef('public.joins_guard()'::regprocedure); n := replace(d, 'new.token := rand_token()', 'new.token := join_code()'); if n = d then raise exception 'joins_guard: place not found'; end if; execute n; end $$;
