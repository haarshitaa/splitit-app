begin;

create extension if not exists pgtap;

select plan(15);

\set alice a4000000-0000-0000-0000-000000000001
\set bob b4000000-0000-0000-0000-000000000002
\set gid d4000000-0000-0000-0000-000000000003

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  (:'alice', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'expense-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Expense Alice"}', now(), now()),
  (:'bob', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'expense-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Expense Bob"}', now(), now());

insert into public.groups (id, name, created_by) values (:'gid', 'Expense Test', :'alice');
insert into public.group_members (group_id, user_id, role) values
  (:'gid', :'alice', 'owner'),
  (:'gid', :'bob', 'member');

select id as cat from public.expense_categories where key = 'food' \gset

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);

select public.create_expense(
  jsonb_build_object(
    'group_id', :'gid', 'description', 'Equal dinner', 'category_id', :'cat',
    'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
    'expense_date', current_date,
    'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
    'participants', jsonb_build_array(
      jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
      jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
    )
  ),
  'd4000000-0000-0000-0000-000000000010'
) as eid \gset

select is((select version from public.expenses where id = :'eid'), 1, 'expense created at version 1');
select is(
  (select coalesce(sum(net_minor), 0)::bigint from public.get_group_balances(:'gid') where user_id = :'alice'),
  5000::bigint,
  'paying for an equal split credits the payer'
);
select throws_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Bad equal', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 5001),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 4999)
      )
    )::text
  ),
  'PT422', null, 'equal allocations are validated'
);

select lives_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Percent dinner', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'percent',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 2500, 'percent_bp', 2500),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 7500, 'percent_bp', 7500)
      )
    )::text
  ),
  'valid percentages are accepted'
);
select throws_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Bad percent', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'percent',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 2500, 'percent_bp', 2500),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 7500, 'percent_bp', 7499)
      )
    )::text
  ),
  'PT422', null, 'percentage totals are validated'
);
select lives_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Shares dinner', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'shares',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 2500, 'share_units', 1),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 7500, 'share_units', 3)
      )
    )::text
  ),
  'valid shares are accepted'
);
select throws_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Bad shares', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'shares',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 2501, 'share_units', 1),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 7499, 'share_units', 3)
      )
    )::text
  ),
  'PT422', null, 'share allocations are validated'
);
select lives_ok(
  format('select public.create_expense(%L::jsonb, null)',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Exact dinner', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'exact',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 4000),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 6000)
      )
    )::text
  ),
  'valid exact amounts are accepted'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select throws_ok(
  format('select public.update_expense(%L, %L::jsonb, 1)',
    :'eid',
    jsonb_build_object(
      'group_id', :'gid', 'description', 'Bob edit', 'category_id', :'cat',
      'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
      'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
      'participants', jsonb_build_array(
        jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
        jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
      )
    )::text
  ),
  'PT403', null, 'ordinary members cannot edit someone else''s expense'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.update_expense(
  :'eid',
  jsonb_build_object(
    'group_id', :'gid', 'description', 'Equal dinner updated', 'category_id', :'cat',
    'amount_minor', 12000, 'currency', 'INR', 'split_method', 'equal',
    'expense_date', current_date,
    'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 12000)),
    'participants', jsonb_build_array(
      jsonb_build_object('user_id', :'alice', 'owed_minor', 6000),
      jsonb_build_object('user_id', :'bob', 'owed_minor', 6000)
    )
  ),
  1
);
select is((select version from public.expenses where id = :'eid'), 2, 'update increments the version');
select is((select amount_minor from public.expenses where id = :'eid'), 12000::bigint, 'update stores the new amount');
select is((select count(*)::integer from public.get_expense_history(:'eid')), 2, 'create and update are in history');

select public.delete_expense(:'eid', 2);
select is((select deleted_at is not null from public.expenses where id = :'eid'), true, 'delete is soft');
select is((select count(*)::integer from public.v_ledger_entries where ref_id = :'eid'), 0, 'deleted expense leaves the ledger');

select public.create_expense(
  jsonb_build_object(
    'group_id', :'gid', 'description', 'Idempotent dinner', 'category_id', :'cat',
    'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
    'expense_date', current_date,
    'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
    'participants', jsonb_build_array(
      jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
      jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
    )
  ),
  'd4000000-0000-0000-0000-000000000020'
) as eid2 \gset
select public.create_expense(
  jsonb_build_object(
    'group_id', :'gid', 'description', 'Idempotent dinner', 'category_id', :'cat',
    'amount_minor', 10000, 'currency', 'INR', 'split_method', 'equal',
    'expense_date', current_date,
    'payers', jsonb_build_array(jsonb_build_object('user_id', :'alice', 'amount_minor', 10000)),
    'participants', jsonb_build_array(
      jsonb_build_object('user_id', :'alice', 'owed_minor', 5000),
      jsonb_build_object('user_id', :'bob', 'owed_minor', 5000)
    )
  ),
  'd4000000-0000-0000-0000-000000000020'
) as eid3 \gset
select is(:'eid2'::uuid, :'eid3'::uuid, 'idempotent create returns the same expense');
reset role;

select * from finish();

rollback;
