begin;

create extension if not exists pgtap;

select plan(18);

-- ---------------------------------------------------------------------------
-- Fixtures (created as postgres; tests run as authenticated roles)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RLS Alice"}', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RLS Bob"}', now(), now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RLS Charlie"}', now(), now());

insert into public.groups (id, name, created_by)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'RLS Trip', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

insert into public.group_members (group_id, user_id, role)
values
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'owner'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'member');

insert into public.payment_details (user_id, upi_id, payee_name)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@okhdfcbank', 'RLS Alice');

insert into public.expenses (id, group_id, description, category_id, amount_minor, currency, split_method, expense_date, created_by, updated_by)
values (
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'RLS Dinner',
  (select id from public.expense_categories where key = 'food'),
  10000,
  'INR',
  'equal',
  current_date,
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
);

insert into public.expense_payers (expense_id, user_id, amount_minor)
values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 10000);

insert into public.expense_participants (expense_id, user_id, owed_minor)
values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 5000),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 5000);

insert into public.settlements (group_id, from_user_id, to_user_id, amount_minor, method, status, settled_on, recorded_by)
values (
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  2000,
  'upi',
  'pending',
  current_date,
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
);

-- ---------------------------------------------------------------------------
-- Alice
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select is((select count(*)::integer from public.profiles), 1, 'Alice sees only her profile');
select is((select count(*)::integer from public.groups), 1, 'Alice sees her group');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances('dddddddd-dddd-dddd-dddd-dddddddddddd') where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  3000::bigint,
  'Alice net balance is 3000 paise'
);

reset role;

-- ---------------------------------------------------------------------------
-- Bob (group member, accepted friend later)
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select is((select count(*)::integer from public.groups), 1, 'Bob sees the shared group');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances('dddddddd-dddd-dddd-dddd-dddddddddddd') where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  (-3000)::bigint,
  'Bob net balance is -3000 paise'
);
select is((select count(*)::integer from public.payment_details where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1, 'Bob sees a co-member UPI ID');
select throws_ok(
  $$update public.expenses set description = 'hacked' where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'$$,
  '42501',
  null,
  'Bob cannot write to expenses directly'
);
reset role;

-- ---------------------------------------------------------------------------
-- Charlie (stranger)
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}', true);

select is((select count(*)::integer from public.groups), 0, 'Charlie sees no groups');
select is((select count(*)::integer from public.payment_details where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'Charlie cannot see Alice UPI');
select is(public.can_see_expense('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'), false, 'Charlie cannot see the expense');
select is((select count(*)::integer from public.get_group_balances('dddddddd-dddd-dddd-dddd-dddddddddddd')), 0, 'Charlie gets no balance rows');
reset role;

-- ---------------------------------------------------------------------------
-- Friendship state machine
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.friendships (requester_id, addressee_id, status) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','pending')$$,
  'Alice can send a friend request'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select lives_ok(
  $$update public.friendships set status = 'accepted', responded_at = now() where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and addressee_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  'Bob can accept the request'
);
select is(public.are_friends('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), true, 'Bob is now friends with Alice');
select is((select count(*)::integer from public.public_profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1, 'Bob can see Alice public profile');
select lives_ok(
  $$insert into public.friendships (requester_id, addressee_id, status) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','cccccccc-cccc-cccc-cccc-cccccccccccc','pending')$$,
  'Bob can request Charlie'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}', true);
select lives_ok(
  $$update public.friendships set status = 'rejected', responded_at = now() where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and addressee_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  'Charlie can reject the request'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.friendships (requester_id, addressee_id, status) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','cccccccc-cccc-cccc-cccc-cccccccccccc','pending')$$,
  'Bob can send a new request after rejection'
);
reset role;

select * from finish();

rollback;
