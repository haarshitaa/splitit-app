begin;

create extension if not exists pgtap;

select plan(13);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('a1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rpc-alice@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RPC Alice"}', now(), now()),
  ('b2000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rpc-bob@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RPC Bob"}', now(), now()),
  ('c3000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rpc-charlie@example.com', extensions.crypt('password123456', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"RPC Charlie"}', now(), now());

insert into public.friendships (requester_id, addressee_id, status)
values ('a1000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002', 'accepted');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select public.create_group('RPC Trip', 'Created by test', 'trip', array['b2000000-0000-0000-0000-000000000002']::uuid[]) as gid \gset

select is((select count(*)::integer from public.groups where id = :'gid'), 1, 'group created');
select is((select count(*)::integer from public.group_members where group_id = :'gid' and left_at is null), 2, 'owner and friend are members');
select is((select count(*)::integer from public.activity_events where group_id = :'gid' and type = 'group_created'), 1, 'group activity written');
select throws_ok(
  $$select public.create_group('Bad Group', null, 'general', array['c3000000-0000-0000-0000-000000000003']::uuid[])$$,
  'PT403',
  null,
  'cannot add a non-friend to a group'
);

select token from public.create_group_invite(:'gid') \gset
select is(length(:'token'), 64, 'invite token is 64 hex characters');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select public.accept_group_invite(:'token') as accepted_gid \gset
select is(:'accepted_gid'::uuid, :'gid'::uuid, 'invite returns the group id');
select is((select count(*)::integer from public.group_members where group_id = :'gid' and user_id = 'c3000000-0000-0000-0000-000000000003' and left_at is null), 1, 'invitee becomes a member');
select is((select count(*)::integer from public.get_my_group_summaries()), 1, 'invitee sees the group summary');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.remove_group_member(:'gid', 'c3000000-0000-0000-0000-000000000003');
select is((select count(*)::integer from public.group_members where group_id = :'gid' and user_id = 'c3000000-0000-0000-0000-000000000003' and left_at is null), 0, 'admin can remove a member');
select public.update_group(:'gid', 'RPC Trip Renamed', null, null, false);
select is((select name from public.groups where id = :'gid'), 'RPC Trip Renamed', 'admin can rename the group');
select is(
  (select count(*)::integer from public.search_users('rpc-bob@example.com')),
  1,
  'exact email search finds the friend'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b2000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok(
  format('select public.leave_group(%L)', :'gid'),
  'a member can leave'
);
select is((select count(*)::integer from public.group_members where group_id = :'gid' and user_id = 'b2000000-0000-0000-0000-000000000002' and left_at is null), 0, 'membership is closed');
reset role;

select * from finish();

rollback;
