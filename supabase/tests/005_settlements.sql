begin;

create extension if not exists pgtap;

select plan(15);

\set alice a5000000-0000-0000-0000-000000000001
\set bob b5000000-0000-0000-0000-000000000002
\set charlie c5000000-0000-0000-0000-000000000003
\set gid d5000000-0000-0000-0000-000000000004

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  (:'alice', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'set-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Set Alice"}', now(), now()),
  (:'bob', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'set-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Set Bob"}', now(), now()),
  (:'charlie', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'set-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Set Charlie"}', now(), now());

insert into public.groups (id, name, created_by) values (:'gid', 'Settlement Test', :'alice');
insert into public.group_members (group_id, user_id, role) values
  (:'gid', :'alice', 'owner'),
  (:'gid', :'bob', 'member');

select id as cat from public.expense_categories where key = 'food' \gset

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.create_expense(
  jsonb_build_object(
    'group_id', :'gid', 'description', 'Settlement dinner', 'category_id', :'cat',
    'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
    'expense_date', current_date,
    'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
    'participants', jsonb_build_array(
      jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
      jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
    )
  )
);
reset role;

-- Bob records a partial payment to Alice.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select public.record_settlement(:'gid', :'bob', :'alice', 2000, 'upi', current_date, 'Partial', 'UPI-REF-1') as sid \gset

select is((select status from public.settlements where id = :'sid'), 'pending', 'settlement starts pending');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances(:'gid') where user_id = :'alice'),
  3000::bigint,
  'recording reduces the outstanding balance immediately'
);
select throws_ok(
  format('select public.confirm_settlement(%L)', :'sid'),
  'PT409', null, 'the recorder cannot confirm their own settlement'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'charlie', 'role', 'authenticated')::text, true);
select throws_ok(
  format('select public.confirm_settlement(%L)', :'sid'),
  'PT403', null, 'a non-party cannot confirm a settlement'
);
select throws_ok(
  format('select public.record_settlement(%L, %L, %L, 100, ''cash'', current_date)', :'gid', :'alice', :'bob'),
  'PT403', null, 'a non-party cannot record a settlement'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.confirm_settlement(:'sid');
select is((select status from public.settlements where id = :'sid'), 'confirmed', 'the counterparty can confirm');
select is((select verification from public.settlements where id = :'sid'), 'recipient_confirmed', 'confirmation is labelled recipient-confirmed');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select public.record_settlement(:'gid', :'bob', :'alice', 1000, 'bank', current_date, 'Second', 'BANK-REF') as sid2 \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.dispute_settlement(:'sid2', 'I did not receive this');
select is((select status from public.settlements where id = :'sid2'), 'disputed', 'the counterparty can dispute');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances(:'gid') where user_id = :'alice'),
  2000::bigint,
  'a disputed settlement still counts until voided'
);
select public.void_settlement(:'sid2', 'Not received');
select is((select status from public.settlements where id = :'sid2'), 'voided', 'voiding records the status');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances(:'gid') where user_id = :'alice'),
  3000::bigint,
  'voiding removes the ledger effect'
);

select throws_ok(
  $$select public.set_payment_details('not-a-vpa')$$,
  'PT422', null, 'invalid UPI IDs are rejected'
);
select public.set_payment_details('alice@okhdfcbank');
select is((select upi_id from public.payment_details where user_id = :'alice'), 'alice@okhdfcbank', 'UPI ID is saved');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.payment_details where user_id = :'alice'), 1, 'a co-member can see the UPI ID');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'charlie', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.payment_details where user_id = :'alice'), 0, 'a stranger cannot see the UPI ID');
reset role;

select * from finish();

rollback;
