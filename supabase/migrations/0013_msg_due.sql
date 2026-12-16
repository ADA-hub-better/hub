-- The conversations the Inbox sync still has to read (changed in GHL, or never read), for the ghl edge function.
create or replace function public.msg_due(p_limit int default 400) returns table (id text, full_done boolean, total int)
language sql stable security definer set search_path = public as $$
  with d as (select t.id, t.full_done, t.conv_at from public.msg_threads t where t.synced_at is null or t.conv_at > t.synced_at)
  select d.id, d.full_done, (select count(*)::int from d) from d order by d.full_done desc, d.conv_at desc nulls last limit p_limit
$$;
revoke execute on function public.msg_due(int) from public, anon, authenticated;
