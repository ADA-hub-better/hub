-- Bring a friend to a free trial, 30 Dec 2026. The thank-you screen gives each booking its own link, hub.ascendance-online.com/f/ and 12 letters or numbers;
-- a friend who opens it books the same class at the same time, and staff see who came with whom.
alter table public.pass_requests add column if not exists friend_code text, add column if not exists friend_of uuid references public.pass_requests(id) on delete set null;
create unique index if not exists pass_requests_friend on public.pass_requests (friend_code) where friend_code is not null;
create index if not exists pass_requests_friend_of on public.pass_requests (friend_of) where friend_of is not null;

-- the links for one booking: brothers and sisters in the same class share one
create or replace function private.friend_links(p_key text) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(x order by x ->> 'date', x ->> 'start'), '[]'::jsonb) from (
    select jsonb_build_object('code', min(r.friend_code), 'kids', jsonb_agg(r.child_first order by r.child_first), 'name', c.name, 'date', r.start_date, 'start', to_char(c.start_time, 'HH24:MI')) x
    from pass_requests r join classes c on c.id = r.class_id where r.booking_key = p_key and r.friend_code is not null group by c.id, r.start_date) q
$$;
revoke all on function private.friend_links(text) from public, anon, authenticated;

do $$ declare d text := pg_get_functiondef('public.trial_request(jsonb)'::regprocedure); n text; begin
  n := replace(d, 'ok_at timestamptz;', 'ok_at timestamptz; pal uuid; bk text := ''trial:'' || case when length(p->>''key'') >= 16 then left(p->>''key'', 80) else gen_random_uuid()::text end;'); if n = d then raise exception 'trial_request: declare not found'; end if; d := n;
  n := replace(d, '''again'', true);', '''again'', true, ''friends'', private.friend_links(bk));'); if n = d then raise exception 'trial_request: again not found'; end if; d := n;
  n := replace(d, '  for k in select * from jsonb_array_elements', '  select id into pal from pass_requests where friend_code = nullif(p->>''friend'', '''');
  for k in select * from jsonb_array_elements'); if n = d then raise exception 'trial_request: loop not found'; end if; d := n;
  n := replace(d, 'photo_ok, marketing_ok)', 'photo_ok, marketing_ok, friend_code, friend_of, booking_key)'); if n = d then raise exception 'trial_request: columns not found'; end if; d := n;
  n := regexp_replace(d, 'end\);(\s+)end loop;(\s+)return jsonb_build_object\(''ok'', true\);', 'end, private.pass_code(), pal, bk);\1end loop;\2return jsonb_build_object(''ok'', true, ''friends'', private.friend_links(bk));'); if n = d then raise exception 'trial_request: end not found'; end if;
  execute n; end $$;

-- what a friend's page needs: the child's first name, and the class and day they are booked in for now (staff may have moved it)
create or replace function public.friend_get(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('first', r.child_first, 'class_id', c.id, 'name', c.name, 'date', coalesce(t.pass_start, r.start_date), 'start', to_char(c.start_time, 'HH24:MI'))
  from pass_requests r left join trials t on t.id = r.trial_id join classes c on c.id = coalesce(t.first_class_id, r.class_id)
  where r.friend_code = p_code and length(p_code) = 12 and r.status in ('new', 'booked') and coalesce(t.status, '') <> 'not_joining' and coalesce(t.pass_start, r.start_date) >= syd_today()
$$;
revoke all on function public.friend_get(text) from public; grant execute on function public.friend_get(text) to anon, authenticated;
