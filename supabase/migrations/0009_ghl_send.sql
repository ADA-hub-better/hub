-- Sending through GoHighLevel: messages can now fail (with the reason kept) and remember GHL's message id.
alter table public.outbox drop constraint if exists outbox_status_check;
alter table public.outbox add constraint outbox_status_check check (status in ('recorded','queued','sent','skipped','failed'));
alter table public.outbox add column if not exists error text;
alter table public.outbox add column if not exists ghl_id text;
