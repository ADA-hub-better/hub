-- Which ad or link brought an enquiry. The booking pages pass on the utm_ words from the link that was tapped: no cookies, and nothing about the person.
alter table public.pass_requests add column if not exists utm text check (length(utm) <= 220);
alter table public.event_bookings add column if not exists utm text check (length(utm) <= 220);

-- "facebook / paid / summer". Plain words only: anything that looks like an email address or a phone number is left out.
create or replace function public.utm_line(p jsonb) returns text language sql immutable set search_path = public as $$
  select nullif(string_agg(v, ' / ' order by i), '') from (
    select i, trim(left(regexp_replace(p->'utm'->>k, '[^[:alnum:] _.+-]', '', 'g'), 50)) v
    from unnest(array['source', 'medium', 'campaign', 'content']) with ordinality x(k, i)
    where coalesce(p->'utm'->>k, '') !~ '@|%40|(\d[ -]?){9}') q where v <> '' $$;
revoke all on function public.utm_line(jsonb) from public, anon, authenticated;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.pass_request(jsonb)'::regprocedure);
  n := replace(d, 'status, consent_at, consent_v)', 'status, consent_at, consent_v, utm)');
  if n = d then raise exception 'pass_request: columns not found'; end if; d := n;
  n := replace(d, 'then left(p->>''consent_v'', 20) end);', 'then left(p->>''consent_v'', 20) end, utm_line(p));');
  if n = d then raise exception 'pass_request: values not found'; end if;
  execute n;
  d := pg_get_functiondef('public.event_book(jsonb)'::regprocedure);
  n := replace(d, 'photo_ok, consent_at, consent_v, amount, status)', 'photo_ok, consent_at, consent_v, utm, amount, status)');
  if n = d then raise exception 'event_book: columns not found'; end if; d := n;
  n := replace(d, 'then left(p->>''consent_v'', 20) end, g.fee,', 'then left(p->>''consent_v'', 20) end, utm_line(p), g.fee,');
  if n = d then raise exception 'event_book: values not found'; end if;
  execute n;
end $$;
