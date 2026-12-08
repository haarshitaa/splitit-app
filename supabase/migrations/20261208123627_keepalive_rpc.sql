-- Minimal public RPC used by the Cloudflare cron keep-alive.
-- It performs database activity without exposing any data.

create or replace function public.keepalive()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
