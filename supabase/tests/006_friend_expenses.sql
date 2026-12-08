begin;

create extension if not exists pgtap;

select plan(6);

\set alice a6000000-0000-0000-0000-000000000001
\set bob b6000000-0000-0000-0000-000000000002
\set charlie c6000000-0000-0000-0000-000000000003

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  (:'alice', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'friend-exp-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Friend Alice"}', now(), now()),
  (:'bob', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'friend-exp-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Friend Bob"}', now(), now()),
  (:'charlie', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'friend-exp-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Friend Charlie"}', now(), now());

insert into public.friendships (requester_id, addressee_id, status)
values (:'alice', :'bob', 'accepted');

select id as cat from public.expense_categories where key = 'food' \gset

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);

select public.create_expense(
  jsonb_build_object(
    'group_id', null,
    'description', 'Friend coffee',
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
  )
) as eid \gset

select is((select group_id from public.expenses where id = :'eid'), null, 'friend expense has no group');
select is((select amount_minor from public.expenses where id = :'eid'), 10000::bigint, 'friend expense amount stored');
select is((select count(*)::integer from public.expense_participants where expense_id = :'eid'), 2, 'both friends participate');
select throws_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', null,
      'description', 'Bad friend expense',
      'category_id', :'cat',
      'amount_minor', 10000,
      'currency', 'INR',
      'split_method', 'equal',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
        jsonb_build_object('user_id', :'charlie', 'owed_minor', 5000)
      )
    )::text
  ),
  'PT403', null, 'non-friends cannot be included in a friend expense'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select is(public.can_see_expense(:'eid'), true, 'the friend can see the expense');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'charlie', 'role', 'authenticated')::text, true);
select is(public.can_see_expense(:'eid'), false, 'a non-participant cannot see the expense');
reset role;

select * from finish();

rollback;
