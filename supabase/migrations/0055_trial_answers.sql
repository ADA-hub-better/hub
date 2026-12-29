-- The free trial page asks about photos and marketing, 29 Dec 2026. The answers come in with the booking. A "no" to marketing goes on the
-- opt-out list once staff book it (not before: anyone could type someone else's number into a public page).
alter table public.pass_requests add column if not exists photo_ok boolean, add column if not exists marketing_ok boolean;
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.trial_request(jsonb)'::regprocedure);
  n := replace(d, 'consent_v, utm)', 'consent_v, utm, photo_ok, marketing_ok)');
  if n = d then raise exception 'trial_request: columns not found'; end if; d := n;
  n := replace(d, 'utm_line(p));', 'utm_line(p), case p->>''photo_ok'' when ''true'' then true when ''false'' then false end, case p->>''marketing_ok'' when ''true'' then true when ''false'' then false end);');
  if n = d then raise exception 'trial_request: values not found'; end if;
  execute n;
end $$;
create or replace function public.web_no_marketing() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'booked' and old.status is distinct from 'booked' and new.marketing_ok is false then
    if m9(new.mobile) ~ '^\d{9}$' then insert into text_suppress (mobile9, family_id, why) values (m9(new.mobile), new.family_id, 'Said no when booking a trial') on conflict do nothing; end if;
    if coalesce(trim(new.email), '') <> '' then insert into mail_suppress (email, family_id, why) values (lower(trim(new.email)), new.family_id, 'Said no when booking a trial') on conflict do nothing; end if;
  end if; return null;
end $$;
revoke all on function public.web_no_marketing() from public, anon, authenticated;
create trigger web_no_marketing after update of status on public.pass_requests for each row execute function public.web_no_marketing();
