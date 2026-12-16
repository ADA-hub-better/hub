-- No more "first sign-in becomes owner": the site is public, so the owner is set here instead.
create or replace function public.link_me(p_name text default null) returns staff
language plpgsql security definer set search_path = public as $$
declare me staff; em text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or em is null then raise exception 'not signed in'; end if;
  select * into me from staff where user_id = auth.uid();
  if found then return me; end if;
  update staff set user_id = auth.uid() where lower(email) = em and user_id is null returning * into me;
  return me; -- null when this email is not on the staff list
end $$;
revoke all on function public.link_me(text) from public, anon;
grant execute on function public.link_me(text) to authenticated;

-- The first owner's staff row was added directly in the database (kept out of this public repo):
-- insert into public.staff (email, name, role) values ('<owner email>', '<owner name>', 'owner') on conflict (email) do nothing;
