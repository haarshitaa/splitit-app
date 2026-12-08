begin;
create extension if not exists pgtap;
select plan(2);
select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'),
  1,
  'notifications is in the realtime publication'
);
select is(
  (select relreplident from pg_class where oid = 'public.notifications'::regclass),
  'd',
  'notifications uses default replica identity'
);
select * from finish();
rollback;
