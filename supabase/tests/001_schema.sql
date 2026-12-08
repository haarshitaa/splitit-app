begin;

create extension if not exists pgtap;

select plan(13);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'groups', 'groups table exists');
select has_table('public', 'expenses', 'expenses table exists');
select has_table('public', 'settlements', 'settlements table exists');
select has_table('public', 'payment_details', 'payment details table exists');
select has_table('public', 'audit_log', 'audit table exists');
select has_table('public', 'idempotency_keys', 'idempotency table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'RLS enabled on profiles'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.expenses'::regclass),
  'RLS enabled on expenses'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.settlements'::regclass),
  'RLS enabled on settlements'
);

select is((select count(*)::integer from public.currencies), 1, 'only INR is seeded');
select is((select count(*)::integer from public.expense_categories), 10, 'ten system categories');
select is(
  (select count(*)::integer from pg_policies where schemaname = 'public' and tablename = 'profiles'),
  2,
  'profiles has select and update policies'
);

select * from finish();

rollback;
