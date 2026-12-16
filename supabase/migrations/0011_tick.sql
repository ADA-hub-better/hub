-- The 2-minute timer: calls the ghl edge function with the random key from private.cron_key.
-- It copies new GHL conversations into the Inbox, sends approved automatic messages (8am-8pm), and works through family emails.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('hub-ghl-tick', '*/2 * * * *', $$
  select net.http_post(
    url := 'https://fsnholfgynnksapwqpyx.supabase.co/functions/v1/ghl',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := jsonb_build_object('cron', (select k from private.cron_key limit 1)),
    timeout_milliseconds := 150000)
$$);
