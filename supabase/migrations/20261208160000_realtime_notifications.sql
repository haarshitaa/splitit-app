-- SplitIt: stream new in-app notifications to the owning user through Realtime.
-- RLS on public.notifications still decides which rows a subscriber may receive.

alter publication supabase_realtime add table public.notifications;
