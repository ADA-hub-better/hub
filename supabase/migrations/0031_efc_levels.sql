-- 22 Dec 2026 (Mark): each student's levels from EFC (programme and current grade), read only, refreshed once a day.
alter table public.efc_members add column if not exists levels jsonb, add column if not exists levels_at timestamptz;
-- the timer: every 15 minutes it carries on (or, once a day, starts) a round through the members, a page at a time
select cron.unschedule('hub-efc-levels') where exists (select 1 from cron.job where jobname = 'hub-efc-levels');
select cron.schedule('hub-efc-levels', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://fsnholfgynnksapwqpyx.supabase.co/functions/v1/efc',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := jsonb_build_object('cron', (select k from private.cron_key limit 1), 'act', 'levels'))
$$);
