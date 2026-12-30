-- A shorter link for class pass families, 30 Dec 2026: hub.ascendance-online.com/p/ and 12 letters or numbers (site/_redirects sends it to /pass/?t=...).
-- 32 characters to choose from, 12 of them: 60 random bits, far too many to guess. No l, o, 0 or 1, so it can be read out. Links already given out keep working.
create or replace function private.pass_code() returns text language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', get_byte(b, i) % 32 + 1, 1), '') from (select gen_random_bytes(12) b) r, generate_series(0, 11) i
$$;
revoke all on function private.pass_code() from public, anon, authenticated;
do $$ declare f text; d text; n text; begin
  foreach f in array array['pass_request(jsonb)|rand_token()|private.pass_code()', 'trial_plan_token()|rand_token()|private.pass_code()', 'pass_week_get(text)|length(p_token) >= 32|length(p_token) >= 12',
    'pass_week_set(text, uuid, uuid, date, boolean)|length(p_token) >= 32|length(p_token) >= 12'] loop
    d := pg_get_functiondef(('public.' || split_part(f, '|', 1))::regprocedure); n := replace(d, split_part(f, '|', 2), split_part(f, '|', 3));
    if n = d then raise exception '% : place not found', f; end if; execute n; end loop;
  d := pg_get_functiondef('private.pass_text(text)'::regprocedure); n := replace(d, '/pass/?t=', '/p/'); if n = d then raise exception 'pass_text: place not found'; end if; execute n;
end $$;
