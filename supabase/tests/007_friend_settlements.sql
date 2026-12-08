begin;

create extension if not exists pgtap;

select plan(7);

\set alice a7000000-0000-0000-0000-000000000001
\set bob b7000000-0000-0000-0000-000000000002
\set charlie c7000000-0000-0000-0000-000000000003

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  (:'alice', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fsx-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"FSX Alice"}', now(), now()),
  (:'bob', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fsx-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"FSX Bob"}', now(), now()),
  (:'charlie', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fsx-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"FSX Charlie"}', now(), now());

insert into public.friendships (requester_id, addressee_id, status)
values (:'alice', :'bob', 'accepted');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select public.record_settlement(null, :'bob', :'alice', 2000, 'upi', current_date, 'Lunch', 'FSREF') as sid \gset

select is((select status from public.settlements where id = :'sid'), 'pending', 'friend settlement starts pending');
select throws_ok(
  format('select public.confirm_settlement(%L)', :'sid'),
  'PT409', null, 'the recorder cannot confirm'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'alice', 'role', 'authenticated')::text, true);
select public.confirm_settlement(:'sid');
select is((select status from public.settlements where id = :'sid'), 'confirmed', 'friend recipient confirms');
select is((select verification from public.settlements where id = :'sid'), 'recipient_confirmed', 'recipient-confirmed wording');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'charlie', 'role', 'authenticated')::text, true);
select throws_ok(
  format('select public.record_settlement(null, %L, %L, 100, ''cash'', current_date)', :'bob', :'alice'),
  'PT403', null, 'non-friends cannot record a friend settlement'
);
select is((select count(*)::integer from public.settlements where id = :'sid'), 0, 'non-party cannot read friend settlement');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'bob', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.settlements where id = :'sid'), 1, 'party can read friend settlement');
reset role;

select * from finish();

rollback;
