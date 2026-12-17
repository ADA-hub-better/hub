-- Attendance sync with EFC.
--  EFC -> hub: check-ins in EFC become hub attendance (present, or make-up/class pass when it isn't their class).
--  hub -> EFC: hub attendance is checked in on EFC (only when switched on in Settings, EFC, and the key can write).
alter table public.attendance add column if not exists source text not null default 'hub';
alter table public.attendance add column if not exists efc_booking text;
alter table public.attendance add column if not exists efc_pushed_at timestamptz;
alter table public.attendance add column if not exists efc_result text;

-- the style an EFC class name stands for (EFC: "Acrobatics", "Circus 5:20pm", "Tiny Stars Enrichment Program"...)
create or replace function public.efc_style(p text) returns text language sql immutable as $$
  select case when p ~* 'grading|training|private|lunch|wonderland|DS$' then null
    when p ~* 'tiny stars' then 'tiny stars' when p ~* '^acro' then 'acro' when p ~* '^contemporary' then 'contemporary'
    when p ~* '^circus' then 'circus' when p ~* '^(ballet|jazz|tap|hip hop|dance)$' then lower(p) end
$$;

create or replace function public.efc_att_sync(p_from date, p_to date) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  -- students added since the import: link them to their EFC record (parent's mobile, else email, and first name)
  update students s set efc_id = m.id from efc_members m, families f
  where f.id = s.family_id and s.efc_id is null
    and ((m.mobile9 is not null and right(regexp_replace(coalesce(f.mobile, ''), '\D', '', 'g'), 9) = m.mobile9)
         or (m.mobile9 is null and lower(trim(f.email)) = lower(trim(m.email))))
    and lower(s.first) = lower(split_part(trim(m.student), ' ', 1))
    and not exists (select 1 from students x where x.efc_id = m.id);

  with b as (
    select b.id, b.member_id, b.date, b.start_time, extract(isodow from b.date)::int - 1 as dow, efc_style(b.name) as style
    from efc_bookings b where b.attended and b.date between p_from and p_to),
  st as (
    select s.id sid, s.efc_id, s.status,
      case when m.groups ~* 'tiny stars' then 'tiny' when m.groups ~* 'shooting' then 'shooting' when m.groups ~* 'shining' then 'shining'
           when m.groups ~* 'future' then 'future' when m.groups ~* 'all stars' then 'all'
           when m.age < 5 then 'tiny' when m.age <= 8 then 'shooting' when m.age <= 11 then 'shining' when m.age <= 14 then 'future' else 'all' end band
    from students s left join efc_members m on m.id = s.efc_id where s.efc_id is not null),
  cand as (
    select st.sid, st.status, b.id bid, b.date, c.id cid,
      exists (select 1 from enrolments e where e.student_id = st.sid and e.class_id = c.id and e.start_date <= b.date and (e.end_date is null or e.end_date >= b.date)) enrolled,
      case when c.age_group = st.band then 0 when c.age_group = 'futureall' and st.band in ('future','all') then 1
           when c.age_group = 'y3to12' and st.band in ('shining','future','all') then 2 when c.age_group = 'open' then 3 else 9 end fit
    from b join st on st.efc_id = b.member_id
    join classes c on c.active and c.day = b.dow and left(c.start_time::text, 5) = b.start_time and lower(c.name) = b.style
    where b.style is not null),
  pick as (select distinct on (sid, bid) * from cand order by sid, bid, (not enrolled), fit, cid),
  ins as (
    insert into attendance (student_id, class_id, date, status, source, efc_booking, efc_pushed_at, efc_result)
    select sid, cid, date, case when enrolled then 'present' when status = 'trial' then 'trial' else 'makeup' end, 'efc', bid, now(), 'From EFC'
    from pick
    on conflict (student_id, class_id, date) do update set efc_booking = coalesce(attendance.efc_booking, excluded.efc_booking)
    returning (xmax = 0) as added)
  select count(*) filter (where added) into n from ins;
  return n;
end $$;
revoke all on function public.efc_att_sync(date, date) from public, anon, authenticated;
grant execute on function public.efc_att_sync(date, date) to service_role;

select cron.schedule('hub-efc-sync', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://fsnholfgynnksapwqpyx.supabase.co/functions/v1/efc',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := jsonb_build_object('cron', (select k from private.cron_key limit 1), 'act', 'sync'),
    timeout_milliseconds := 60000)
$$);
