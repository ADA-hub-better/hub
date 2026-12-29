-- Make-ups run out on 31 December of the year the class was missed, as the joining terms say (29 Dec 2026). They used to last a set number of weeks.
-- makeupEnd() in site/app.js does the same for classes staff mark.
do $$ declare d text := pg_get_functiondef('public.portal_away(text,uuid,uuid,date,text)'::regprocedure); n text; begin
  n := regexp_replace(d, '\n\s*wk := coalesce\([^\n]*', '');
  n := replace(replace(n, 'p_date + wk * 7', 'make_date(extract(year from p_date)::int, 12, 31)'), ' wk int;', '');
  if n ~ '\mwk\M' or n !~ 'make_date' then raise exception 'portal_away: place not found'; end if; execute n; end $$;
update public.settings set value = value - 'makeup_weeks' where key = 'studio';
