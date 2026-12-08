begin;
create extension if not exists pgtap;
select plan(8);
\set alice a9000000-0000-0000-0000-000000000001
\set bob b9000000-0000-0000-0000-000000000002
\set gid d9000000-0000-0000-0000-000000000003
insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
 (:'alice','00000000-0000-0000-0000-000000000000','authenticated','authenticated','rep-alice@example.com',extensions.crypt('password123456',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"display_name":"Rep Alice"}',now(),now()),
 (:'bob','00000000-0000-0000-0000-000000000000','authenticated','authenticated','rep-bob@example.com',extensions.crypt('password123456',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"display_name":"Rep Bob"}',now(),now());
insert into public.groups (id,name,created_by) values (:'gid','Report Group',:'alice');
insert into public.group_members (group_id,user_id,role) values (:'gid',:'alice','owner'),(:'gid',:'bob','member');
select id as cat from public.expense_categories where key='food' \gset
set local role authenticated;
select set_config('request.jwt.claims',json_build_object('sub',:'alice','role','authenticated')::text,true);
select public.create_expense(jsonb_build_object(
 'group_id',:'gid','description','Report dinner','category_id',:'cat','amount_minor',3000,'currency','INR','split_method','equal','expense_date',current_date,
 'payers',jsonb_build_array(jsonb_build_object('user_id',:'alice','amount_minor',3000)),
 'participants',jsonb_build_array(jsonb_build_object('user_id',:'alice','owed_minor',1500),jsonb_build_object('user_id',:'bob','owed_minor',1500))
));
select is((select total_minor from public.get_group_category_report(:'gid',current_date-1,current_date+1) where category_name='Food'),3000::bigint,'category total');
select is((select my_share_minor from public.get_group_category_report(:'gid',current_date-1,current_date+1) where category_name='Food'),1500::bigint,'my category share');
select is((select share_minor from public.get_group_member_report(:'gid',current_date-1,current_date+1) where user_id=:'bob'),1500::bigint,'bob share');
select is((select paid_minor from public.get_group_member_report(:'gid',current_date-1,current_date+1) where user_id=:'alice'),3000::bigint,'alice paid');
select is((select net_minor from public.get_dashboard_summary(current_date-1,current_date+1)),1500::bigint,'dashboard net');
select is((select owed_minor from public.get_dashboard_summary(current_date-1,current_date+1)),1500::bigint,'dashboard owed');
select is((select month_spend_minor from public.get_dashboard_summary(current_date-1,current_date+1)),1500::bigint,'dashboard spend');
select is((select group_count from public.get_dashboard_summary(current_date-1,current_date+1)),1,'dashboard group count');
reset role;
select * from finish();
rollback;
