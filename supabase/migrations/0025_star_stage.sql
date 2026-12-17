-- Star Stage: the Parent Hub game (a dance rhythm game, like AMA OS's Dojo Quest). Each child has their own dancer.
-- Real life opens the game: every class they come to opens more stages, finishing a real level at the studio opens the next
-- chapter and its Showcase, and skills ticked off by teachers become their star-power tricks.
-- Coins exist only in the game (they cost the studio nothing). The server decides what is open and caps coins per stage.

create table if not exists public.game_state (
  student_id uuid primary key references public.students(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  plays int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.game_state enable row level security;
drop policy if exists game_state_staff on public.game_state;
create policy game_state_staff on public.game_state for select to authenticated using (public.is_staff());

-- what the shop sells (coins), and what real life gives
create or replace function public.game_items() returns jsonb language sql immutable as $$
  select '{
    "outfit:purple":0,"outfit:pink":60,"outfit:teal":60,"outfit:tutu":150,"outfit:jazz":150,"outfit:stripes":220,"outfit:gold":350,"outfit:galaxy":600,
    "hair:bun":0,"hair:short":0,"hair:pony":40,"hair:pigtails":60,"hair:curly":80,"hair:long":80,"hair:crown":400,
    "stage:studio":0,"stage:theatre":150,"stage:spot":250,"stage:bigtop":300,"stage:night":450,"stage:beach":350,
    "fx:hearts":0,"fx:stars":120,"fx:confetti":200,"fx:bubbles":160,
    "outfit:sash":-1
  }'::jsonb
$$;

-- the child's game: their saved state plus what real life has opened
create or replace function public.game_view(p_student uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select * from students where id = p_student),
  att as (select count(*)::int n from attendance a where a.student_id = p_student and a.status in ('present','makeup','trial')),
  discs as (
    select p.discipline from enrolments e join classes c on c.id = e.class_id join programs p on p.id = c.program_id
      where e.student_id = p_student and (e.end_date is null or e.end_date >= syd_today()) and p.discipline <> 'mixed'
    union select sk.discipline from student_skills k join skills sk on sk.id = k.skill_id where k.student_id = p_student),
  wl as (select discipline from discs union select 'dance' where not exists (select 1 from discs)),
  lv as (select sk.discipline, sk.level, min(sk.sort) ms, count(*) total, count(k.skill_id) done
         from skills sk left join student_skills k on k.skill_id = sk.id and k.student_id = p_student group by sk.discipline, sk.level)
  select jsonb_build_object(
    'student', (select jsonb_build_object('id', id, 'first', first) from s),
    'state', coalesce((select state from game_state where student_id = p_student), '{}'::jsonb),
    'classes', (select n from att),
    'start', 5, 'per_class', 3,
    'items', game_items(),
    'worlds', coalesce((select jsonb_agg(jsonb_build_object('id', d.discipline,
        'levels', coalesce((select jsonb_agg(jsonb_build_object('name', l.level, 'done', l.done, 'total', l.total, 'complete', l.done = l.total) order by l.ms) from lv l where l.discipline = d.discipline), '[]'::jsonb),
        'tricks', coalesce((select jsonb_agg(sk.name order by k.achieved_on) from student_skills k join skills sk on sk.id = k.skill_id where k.student_id = p_student and sk.discipline = d.discipline), '[]'::jsonb))
      order by d.discipline) from (select distinct discipline from wl) d), '[]'::jsonb))
$$;
revoke all on function public.game_view(uuid) from public, anon, authenticated;

-- is this stage open? stage ids: "<world>:<chapter>-<n>" (n 1..8) or "<world>:<chapter>-S" (the Showcase). Chapters count from 1.
create or replace function public.game_open(v jsonb, p_world text, p_stage text) returns boolean language plpgsql stable as $$
declare w jsonb; ch int; n text; lvls jsonb; nl int; done jsonb := coalesce(v->'state'->'best', '{}'::jsonb); idx int; i int;
begin
  select x into w from jsonb_array_elements(v->'worlds') x where x->>'id' = p_world; if w is null then return false; end if;
  if p_stage !~ '^\d{1,2}-(\d{1,2}|S)$' then return false; end if;
  ch := split_part(p_stage, '-', 1)::int; n := split_part(p_stage, '-', 2);
  lvls := w->'levels'; nl := greatest(jsonb_array_length(lvls), 1);
  if ch < 1 or ch > nl + 1 then return false; end if;                                   -- real levels, then the Encore chapter
  if ch > 1 and jsonb_array_length(lvls) >= ch - 1 and not (lvls->(ch - 2)->>'complete')::boolean then return false; end if; -- finish that level at the studio
  if ch = nl + 1 and (jsonb_array_length(lvls) = 0 or not (lvls->(nl - 1)->>'complete')::boolean) then return false; end if;
  if n = 'S' then                                                                         -- the Showcase: every stage of the chapter done
    for i in 1..8 loop if not done ? (p_world || ':' || ch || '-' || i) then return false; end if; end loop;
    return true;
  end if;
  if n::int < 1 or n::int > (case when ch = nl + 1 then 30 else 8 end) then return false; end if;
  idx := (ch - 1) * 8 + n::int;                                                           -- classes open stages across the world
  return idx <= (v->>'start')::int + (v->>'per_class')::int * (v->>'classes')::int;
end $$;

create or replace function public.portal_game(p_token text, p_student uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from students s join families f on f.id = s.family_id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student and s.status <> 'past') then
    raise exception 'Link not valid.'; end if;
  return game_view(p_student);
end $$;

-- a finished stage: keep the best score and stars, add coins (capped), and count the play
create or replace function public.portal_game_save(p_token text, p_student uuid, p_world text, p_stage text, p_score int, p_stars int, p_coins int) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; st jsonb; key text; best jsonb; add int; last timestamptz;
begin
  v := portal_game(p_token, p_student); st := v->'state';
  if not game_open(v, p_world, p_stage) then raise exception 'That stage is not open yet.'; end if;
  last := nullif(st->>'last_save', '')::timestamptz;
  if last is not null and last > now() - interval '15 seconds' then raise exception 'Slow down, superstar!'; end if;
  key := p_world || ':' || p_stage;
  add := least(greatest(coalesce(p_coins, 0), 0), case when p_stage like '%-S' then 150 else 60 end);
  if coalesce(p_stars, 0) < 1 then add := least(add, 5); end if;
  best := coalesce(st->'best'->key, '{}'::jsonb);
  if coalesce(p_stars, 0) >= 1 and (coalesce((best->>'score')::int, -1) < p_score) then
    best := jsonb_build_object('score', least(greatest(p_score, 0), 10000000), 'stars', least(greatest(p_stars, 0), 3), 'on', syd_today());
    st := jsonb_set(st, '{best}', coalesce(st->'best', '{}'::jsonb) || jsonb_build_object(key, best));
  end if;
  st := st || jsonb_build_object('coins', coalesce((st->>'coins')::int, 0) + add, 'last_save', now());
  insert into game_state (student_id, state, plays) values (p_student, st, 1)
    on conflict (student_id) do update set state = excluded.state, plays = game_state.plays + 1, updated_at = now();
  return jsonb_build_object('ok', true, 'added', add, 'coins', (st->>'coins')::int, 'best', st->'best');
end $$;

-- the shop and the wardrobe
create or replace function public.portal_game_buy(p_token text, p_student uuid, p_item text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; st jsonb; price int; coins int;
begin
  v := portal_game(p_token, p_student); st := v->'state';
  price := (game_items()->>p_item)::int;
  if price is null or price < 0 then raise exception 'That is not in the shop.'; end if;
  if coalesce(st->'owned', '[]'::jsonb) ? p_item or price = 0 then raise exception 'You already have this.'; end if;
  coins := coalesce((st->>'coins')::int, 0);
  if coins < price then raise exception 'Not enough coins yet. Play more stages!'; end if;
  st := st || jsonb_build_object('coins', coins - price, 'owned', coalesce(st->'owned', '[]'::jsonb) || to_jsonb(p_item));
  insert into game_state (student_id, state) values (p_student, st) on conflict (student_id) do update set state = excluded.state, updated_at = now();
  return jsonb_build_object('ok', true, 'coins', coins - price, 'owned', st->'owned');
end $$;

create or replace function public.portal_game_wear(p_token text, p_student uuid, p_look jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; st jsonb; own jsonb; slot text; it text; look jsonb := '{}'::jsonb; items jsonb := game_items(); anyLevel boolean;
begin
  v := portal_game(p_token, p_student); st := v->'state'; own := coalesce(st->'owned', '[]'::jsonb);
  select exists (select 1 from jsonb_array_elements(v->'worlds') w, jsonb_array_elements(w->'levels') l where (l->>'complete')::boolean) into anyLevel;
  foreach slot in array array['outfit','hair','stage','fx'] loop
    it := p_look->>slot; if it is null then continue; end if;
    if not (items ? (slot || ':' || it)) then raise exception 'Unknown item.'; end if;
    if (items->>(slot || ':' || it))::int > 0 and not own ? (slot || ':' || it) then raise exception 'Buy it in the shop first.'; end if;
    if (items->>(slot || ':' || it))::int < 0 and not anyLevel then raise exception 'Finish a level at the studio to wear the sash.'; end if;
    look := look || jsonb_build_object(slot, it);
  end loop;
  if p_look ? 'skin' then look := look || jsonb_build_object('skin', least(greatest(coalesce((p_look->>'skin')::int, 0), 0), 5)); end if;
  if p_look ? 'hc' then look := look || jsonb_build_object('hc', least(greatest(coalesce((p_look->>'hc')::int, 0), 0), 5)); end if;
  if p_look ? 'name' then look := look || jsonb_build_object('name', left(regexp_replace(coalesce(p_look->>'name', ''), '[^A-Za-z0-9 ''-]', '', 'g'), 16)); end if;
  st := st || jsonb_build_object('look', coalesce(st->'look', '{}'::jsonb) || look);
  insert into game_state (student_id, state) values (p_student, st) on conflict (student_id) do update set state = excluded.state, updated_at = now();
  return jsonb_build_object('ok', true, 'look', st->'look');
end $$;

-- the daily studio quiz: a few coins once a day
create or replace function public.portal_game_quiz(p_token text, p_student uuid, p_right int) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; st jsonb; add int;
begin
  v := portal_game(p_token, p_student); st := v->'state';
  if st->>'quiz_on' = syd_today()::text then return jsonb_build_object('ok', true, 'added', 0, 'coins', coalesce((st->>'coins')::int, 0), 'done', true); end if;
  add := least(greatest(coalesce(p_right, 0), 0), 5) * 6;
  st := st || jsonb_build_object('coins', coalesce((st->>'coins')::int, 0) + add, 'quiz_on', syd_today());
  insert into game_state (student_id, state) values (p_student, st) on conflict (student_id) do update set state = excluded.state, updated_at = now();
  return jsonb_build_object('ok', true, 'added', add, 'coins', (st->>'coins')::int);
end $$;

do $$ declare fn text; begin
  foreach fn in array array['portal_game(text,uuid)','portal_game_save(text,uuid,text,text,int,int,int)','portal_game_buy(text,uuid,text)',
    'portal_game_wear(text,uuid,jsonb)','portal_game_quiz(text,uuid,int)'] loop
    execute 'revoke all on function public.' || fn || ' from public';
    execute 'grant execute on function public.' || fn || ' to anon, authenticated';
  end loop;
end $$;
revoke all on function public.game_open(jsonb,text,text) from public, anon, authenticated;
