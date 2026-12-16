-- Each automatic message is created once per record (e.g. 'hold_start:<hold id>'), even with several staff devices open.
create unique index outbox_related_once on public.outbox (related) where related is not null;
