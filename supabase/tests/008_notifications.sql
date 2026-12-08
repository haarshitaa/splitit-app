begin;

create extension if not exists pgtap;

select plan(8);

\set alice a8000000-0000-0000-0000-000000000001
\set bob b8000000-0000-0000-0000-000000000002
\set charlie c8000000-0000-0000-0000-000000000003

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  (:'alice', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'notif-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Notif Alice"}', now(), now()),
  (:'bob', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'notif-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Notif Bob"}', now(), now()),
  (:'charlie', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'notif-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Notif Charlie"}', now(), now());

insert into public.friendships (requester_id, addressee_id, status)
values (:'alice', :'bob', 'accepted');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.create_group('Notif Group', null, 'general', array[:'bob']::uuid[]) as gid \gset
select id as cat from public.expense_categories where key = 'food' \gset
select public.create_expense(jsonb_build_object(
  'group_id', :'gid',
  'description', 'Notif dinner',
  'category_id', :'cat',
  'amount_minor', 10000,
  'currency', 'INR',
  'split_method', 'equal',
  'expense_date', current_date,
  'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
  'participants', jsonb_build_array(
    jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
    jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
  )
));
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select public.record_settlement(:'gid', :'bob', :'alice', 2000, 'upi', current_date, 'Pay', 'REF') as sid \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.confirm_settlement(:'sid');
insert into public.friendships (requester_id, addressee_id, status)
values (:'alice', :'charlie', 'pending');
reset role;

set constraints all immediate;

select is((select count(*)::integer from public.notifications where user_id = :'bob'), 3, 'bob gets group, expense and confirmation notifications');
select is((select count(*)::integer from public.notifications where user_id = :'alice'), 1, 'alice gets the settlement notification');
select is((select count(*)::integer from public.notifications where user_id = :'charlie'), 1, 'charlie gets the friend request notification');
select is((select count(*)::integer from public.notifications where user_id = :'bob' and read_at is null), 3, 'notifications start unread');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
update public.notifications set read_at = now() where user_id = :'bob' and read_at is null;
reset role;

select is((select count(*)::integer from public.notifications where user_id = :'bob' and read_at is null), 0, 'bob can mark his notifications read');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
update public.notifications set read_at = now() where user_id = :'alice' and read_at is null;
reset role;

select is((select count(*)::integer from public.notifications where user_id = :'alice' and read_at is null), 1, 'bob cannot mark alice notifications read');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'charlie', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.notifications where user_id = :'bob'), 0, 'charlie cannot read bob notifications');
select is((select count(*)::integer from public.notifications where user_id = :'charlie'), 1, 'charlie reads only his notifications');
reset role;

select * from finish();

rollback;
