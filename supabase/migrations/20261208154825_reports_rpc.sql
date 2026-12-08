-- SplitIt: dashboard and group reporting aggregates

create or replace function public.get_dashboard_summary(
  p_from date default (date_trunc('month', current_date))::date,
  p_to date default current_date
)
returns table (
  net_minor bigint,
  owed_minor bigint,
  owe_minor bigint,
  month_spend_minor bigint,
  month_paid_minor bigint,
  group_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with group_nets as (
    select l.group_id, sum(l.delta_minor)::bigint as net
    from public.v_ledger_entries l
    where l.user_id = (select auth.uid())
      and l.group_id is not null
    group by l.group_id
  )
  select
    coalesce((
      select sum(l.delta_minor)::bigint
      from public.v_ledger_entries l
      where l.user_id = (select auth.uid())
    ), 0)::bigint as net_minor,
    coalesce((select sum(g.net) from group_nets g where g.net > 0), 0)::bigint as owed_minor,
    coalesce((select sum(-g.net) from group_nets g where g.net < 0), 0)::bigint as owe_minor,
    coalesce((
      select sum(pt.owed_minor)::bigint
      from public.expense_participants pt
      join public.expenses e on e.id = pt.expense_id
      where pt.user_id = (select auth.uid())
        and e.deleted_at is null
        and e.expense_date between p_from and p_to
    ), 0)::bigint as month_spend_minor,
    coalesce((
      select sum(p.amount_minor)::bigint
      from public.expense_payers p
      join public.expenses e on e.id = p.expense_id
      where p.user_id = (select auth.uid())
        and e.deleted_at is null
        and e.expense_date between p_from and p_to
    ), 0)::bigint as month_paid_minor,
    (
      select count(*)::integer
      from public.group_members gm
      where gm.user_id = (select auth.uid()) and gm.left_at is null
    ) as group_count;
$$;

create or replace function public.get_group_category_report(
  p_group uuid,
  p_from date,
  p_to date
)
returns table (
  category_name text,
  total_minor bigint,
  my_share_minor bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.name,
    coalesce(sum(e.amount_minor), 0)::bigint as total_minor,
    coalesce(sum(pt.owed_minor), 0)::bigint as my_share_minor
  from public.expenses e
  join public.expense_categories c on c.id = e.category_id
  left join public.expense_participants pt
    on pt.expense_id = e.id and pt.user_id = (select auth.uid())
  where e.group_id = p_group
    and e.deleted_at is null
    and e.expense_date between p_from and p_to
  group by c.id, c.name
  order by total_minor desc, c.name;
$$;

create or replace function public.get_group_member_report(
  p_group uuid,
  p_from date,
  p_to date
)
returns table (
  user_id uuid,
  display_name text,
  paid_minor bigint,
  share_minor bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with members as (
    select gm.user_id
    from public.group_members gm
    where gm.group_id = p_group and gm.left_at is null
  ),
  paid as (
    select p.user_id, sum(p.amount_minor)::bigint as amount
    from public.expense_payers p
    join public.expenses e on e.id = p.expense_id
    where e.group_id = p_group
      and e.deleted_at is null
      and e.expense_date between p_from and p_to
    group by p.user_id
  ),
  shares as (
    select pt.user_id, sum(pt.owed_minor)::bigint as amount
    from public.expense_participants pt
    join public.expenses e on e.id = pt.expense_id
    where e.group_id = p_group
      and e.deleted_at is null
      and e.expense_date between p_from and p_to
    group by pt.user_id
  )
  select
    m.user_id,
    coalesce(pp.display_name, 'Member') as display_name,
    coalesce(paid.amount, 0)::bigint as paid_minor,
    coalesce(shares.amount, 0)::bigint as share_minor
  from members m
  left join public.public_profiles pp on pp.id = m.user_id
  left join paid on paid.user_id = m.user_id
  left join shares on shares.user_id = m.user_id
  order by display_name;
$$;

revoke all on function public.get_dashboard_summary(date, date) from public;
revoke all on function public.get_group_category_report(uuid, date, date) from public;
revoke all on function public.get_group_member_report(uuid, date, date) from public;

grant execute on function public.get_dashboard_summary(date, date) to authenticated;
grant execute on function public.get_group_category_report(uuid, date, date) to authenticated;
grant execute on function public.get_group_member_report(uuid, date, date) to authenticated;
