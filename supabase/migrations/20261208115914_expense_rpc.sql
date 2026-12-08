-- SplitIt: atomic expense write RPCs and allocation validation
-- The client proposes allocations; Postgres validates totals and split rules.

create unique index if not exists expenses_client_request_unique
  on public.expenses (created_by, client_request_id)
  where client_request_id is not null;

create or replace function public.assert_expense_members(
  p_group uuid,
  p_payers jsonb,
  p_participants jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_user uuid;
begin
  if p_group is not null and not public.is_group_member(p_group) then
    raise exception 'You are not a member of this group' using errcode = 'PT403';
  end if;

  for v_user in
    select distinct u
    from (
      select (x ->> 'user_id')::uuid as u
      from jsonb_array_elements(coalesce(p_payers, '[]'::jsonb)) x
      union all
      select (x ->> 'user_id')::uuid
      from jsonb_array_elements(coalesce(p_participants, '[]'::jsonb)) x
    ) users
  loop
    if v_user is null then
      raise exception 'Every payer and participant needs a user' using errcode = 'PT422';
    end if;

    if p_group is not null then
      if not exists (
        select 1 from public.group_members gm
        where gm.group_id = p_group
          and gm.user_id = v_user
          and gm.left_at is null
      ) then
        raise exception 'Every payer and participant must be an active group member'
          using errcode = 'PT422';
      end if;
    elsif v_user <> v_uid and not public.are_friends(v_user) then
      raise exception 'Friend expenses can only include you and accepted friends'
        using errcode = 'PT403';
    end if;
  end loop;
end;
$$;

create or replace function public.assert_expense_allocations(p_expense uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount bigint;
  v_method public.split_method;
  v_bad bigint := 0;
  v_sum bigint;
begin
  select e.amount_minor, e.split_method
  into v_amount, v_method
  from public.expenses e
  where e.id = p_expense;

  if v_amount is null then
    raise exception 'Expense not found' using errcode = 'PT404';
  end if;

  perform public.assert_expense_totals(p_expense);

  if v_method = 'equal' then
    select count(*) into v_bad
    from (
      select
        pt.owed_minor,
        (v_amount / count(*) over ())
          + case
              when row_number() over (order by pt.user_id) <= (v_amount % count(*) over ())
              then 1 else 0
            end as expected
      from public.expense_participants pt
      where pt.expense_id = p_expense
    ) allocations
    where allocations.owed_minor <> allocations.expected;

  elsif v_method = 'percent' then
    if exists (
      select 1 from public.expense_participants pt
      where pt.expense_id = p_expense and pt.percent_bp is null
    ) then
      raise exception 'Every participant needs a percentage' using errcode = 'PT422';
    end if;

    select coalesce(sum(pt.percent_bp), 0)::bigint into v_sum
    from public.expense_participants pt
    where pt.expense_id = p_expense;

    if v_sum <> 10000 then
      raise exception 'Percentages must add up to 100%%' using errcode = 'PT422';
    end if;

    select count(*) into v_bad
    from (
      with raw as (
        select
          pt.user_id,
          pt.owed_minor,
          (v_amount * pt.percent_bp) / 10000 as base,
          (v_amount * pt.percent_bp) % 10000 as rem
        from public.expense_participants pt
        where pt.expense_id = p_expense
      ),
      ranked as (
        select
          raw.*,
          row_number() over (order by raw.rem desc, raw.user_id) as rn,
          sum(raw.base) over () as base_sum
        from raw
      )
      select 1
      from ranked
      where ranked.owed_minor
        <> ranked.base
           + case when ranked.rn <= v_amount - ranked.base_sum then 1 else 0 end
    ) mismatches;

  elsif v_method = 'shares' then
    if exists (
      select 1 from public.expense_participants pt
      where pt.expense_id = p_expense
        and (pt.share_units is null or pt.share_units <= 0)
    ) then
      raise exception 'Every participant needs a positive share' using errcode = 'PT422';
    end if;

    select count(*) into v_bad
    from (
      with raw as (
        select
          pt.user_id,
          pt.owed_minor,
          round(pt.share_units * 1000000)::bigint as weight
        from public.expense_participants pt
        where pt.expense_id = p_expense
      ),
      total as (
        select sum(raw.weight)::bigint as w from raw
      ),
      calc as (
        select
          raw.user_id,
          raw.owed_minor,
          (v_amount * raw.weight) / total.w as base,
          (v_amount * raw.weight) % total.w as rem
        from raw, total
        where total.w > 0
      ),
      ranked as (
        select
          calc.*,
          row_number() over (order by calc.rem desc, calc.user_id) as rn,
          sum(calc.base) over () as base_sum
        from calc
      )
      select 1
      from ranked
      where ranked.owed_minor
        <> ranked.base
           + case when ranked.rn <= v_amount - ranked.base_sum then 1 else 0 end
    ) mismatches;

    if v_bad > 0 then
      raise exception 'Shares do not add up to the expense total' using errcode = 'PT422';
    end if;
  end if;

  if v_bad > 0 then
    raise exception 'Allocations do not match the selected split method' using errcode = 'PT422';
  end if;
end;
$$;

create or replace function public.expense_snapshot(p_expense uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'expense', to_jsonb(e),
    'payers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'amount_minor', p.amount_minor
      ) order by p.user_id)
      from public.expense_payers p
      where p.expense_id = e.id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', pt.user_id,
        'owed_minor', pt.owed_minor,
        'percent_bp', pt.percent_bp,
        'share_units', pt.share_units
      ) order by pt.user_id)
      from public.expense_participants pt
      where pt.expense_id = e.id
    ), '[]'::jsonb)
  )
  from public.expenses e
  where e.id = p_expense;
$$;

create or replace function public.create_expense(
  p_payload jsonb,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_existing uuid;
  v_group uuid;
  v_group_currency char(3);
  v_amount bigint;
  v_currency char(3);
  v_method public.split_method;
  v_category uuid;
  v_date date;
  v_description text;
  v_notes text;
  v_payers jsonb := coalesce(p_payload -> 'payers', '[]'::jsonb);
  v_participants jsonb := coalesce(p_payload -> 'participants', '[]'::jsonb);
  v_count bigint;
  v_distinct bigint;
  v_payer_sum bigint;
  v_participant_sum bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if p_payload is null then
    raise exception 'Expense payload is required' using errcode = 'PT422';
  end if;

  if p_client_request_id is not null then
    select e.id into v_existing
    from public.expenses e
    where e.created_by = v_uid and e.client_request_id = p_client_request_id;
    if v_existing is not null then
      return v_existing;
    end if;
  end if;

  v_group := nullif(p_payload ->> 'group_id', '')::uuid;
  v_amount := nullif(p_payload ->> 'amount_minor', '')::bigint;
  v_currency := coalesce(nullif(p_payload ->> 'currency', ''), 'INR')::char(3);
  v_method := nullif(p_payload ->> 'split_method', '')::public.split_method;
  v_category := nullif(p_payload ->> 'category_id', '')::uuid;
  v_date := coalesce(nullif(p_payload ->> 'expense_date', '')::date, current_date);
  v_description := trim(coalesce(p_payload ->> 'description', ''));
  v_notes := nullif(trim(coalesce(p_payload ->> 'notes', '')), '');

  if v_amount is null or v_amount <= 0 or v_amount > 1000000000 then
    raise exception 'Amount must be between 1 paisa and 1 crore' using errcode = 'PT422';
  end if;
  if v_description = '' or char_length(v_description) > 200 then
    raise exception 'Description must be 1-200 characters' using errcode = 'PT422';
  end if;
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'Notes are too long' using errcode = 'PT422';
  end if;
  if v_method is null then
    raise exception 'A split method is required' using errcode = 'PT422';
  end if;
  if v_currency <> 'INR' then
    raise exception 'Only INR is supported in the MVP' using errcode = 'PT422';
  end if;
  if v_category is null or not exists (
    select 1 from public.expense_categories c where c.id = v_category
  ) then
    raise exception 'Category not found' using errcode = 'PT404';
  end if;

  if v_group is not null then
    select g.currency into v_group_currency
    from public.groups g
    where g.id = v_group and g.deleted_at is null;
    if v_group_currency is null then
      raise exception 'Group not found' using errcode = 'PT404';
    end if;
    if not public.is_group_member(v_group) then
      raise exception 'You are not a member of this group' using errcode = 'PT403';
    end if;
    if v_group_currency <> v_currency then
      raise exception 'Expense currency must match the group currency' using errcode = 'PT422';
    end if;
  end if;

  if jsonb_array_length(v_payers) = 0 or jsonb_array_length(v_participants) = 0 then
    raise exception 'At least one payer and one participant are required' using errcode = 'PT422';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_payers);
  select count(distinct (x ->> 'user_id')) into v_distinct from jsonb_array_elements(v_payers) x;
  if v_count <> v_distinct then
    raise exception 'A payer can only appear once' using errcode = 'PT422';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_participants);
  select count(distinct (x ->> 'user_id')) into v_distinct from jsonb_array_elements(v_participants) x;
  if v_count <> v_distinct then
    raise exception 'A participant can only appear once' using errcode = 'PT422';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_payers) x
    where (x ->> 'amount_minor') is null
       or (x ->> 'amount_minor')::bigint < 0
  ) then
    raise exception 'Payer amounts must be zero or positive' using errcode = 'PT422';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_participants) x
    where (x ->> 'owed_minor') is null
       or (x ->> 'owed_minor')::bigint < 0
  ) then
    raise exception 'Participant amounts must be zero or positive' using errcode = 'PT422';
  end if;

  select coalesce(sum((x ->> 'amount_minor')::bigint), 0) into v_payer_sum
  from jsonb_array_elements(v_payers) x;

  select coalesce(sum((x ->> 'owed_minor')::bigint), 0) into v_participant_sum
  from jsonb_array_elements(v_participants) x;

  if v_payer_sum <> v_amount or v_participant_sum <> v_amount then
    raise exception 'Payers and participants must add up to the total' using errcode = 'PT422';
  end if;

  perform public.assert_expense_members(v_group, v_payers, v_participants);

  begin
    insert into public.expenses (
      group_id, description, notes, category_id, amount_minor, currency,
      split_method, expense_date, created_by, updated_by, client_request_id
    )
    values (
      v_group, v_description, v_notes, v_category, v_amount, v_currency,
      v_method, v_date, v_uid, v_uid, p_client_request_id
    )
    returning id into v_id;
  exception when unique_violation then
    if p_client_request_id is not null then
      select e.id into v_existing
      from public.expenses e
      where e.created_by = v_uid and e.client_request_id = p_client_request_id;
      if v_existing is not null then
        return v_existing;
      end if;
    end if;
    raise;
  end;

  insert into public.expense_payers (expense_id, user_id, amount_minor)
  select v_id, (x ->> 'user_id')::uuid, (x ->> 'amount_minor')::bigint
  from jsonb_array_elements(v_payers) x;

  insert into public.expense_participants (
    expense_id, user_id, owed_minor, percent_bp, share_units
  )
  select
    v_id,
    (x ->> 'user_id')::uuid,
    (x ->> 'owed_minor')::bigint,
    nullif(x ->> 'percent_bp', '')::integer,
    nullif(x ->> 'share_units', '')::numeric
  from jsonb_array_elements(v_participants) x;

  perform public.assert_expense_allocations(v_id);

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_group, v_uid, 'expense_created', 'expense', v_id,
    jsonb_build_object('description', v_description, 'amount_minor', v_amount)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'expense.created', 'expense', v_id, public.expense_snapshot(v_id));

  return v_id;
end;
$$;

create or replace function public.update_expense(
  p_expense uuid,
  p_payload jsonb,
  p_expected_version integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_created_by uuid;
  v_old_group uuid;
  v_group uuid;
  v_version integer;
  v_deleted_at timestamptz;
  v_before jsonb;
  v_group_currency char(3);
  v_amount bigint;
  v_currency char(3);
  v_method public.split_method;
  v_category uuid;
  v_date date;
  v_description text;
  v_notes text;
  v_payers jsonb := coalesce(p_payload -> 'payers', '[]'::jsonb);
  v_participants jsonb := coalesce(p_payload -> 'participants', '[]'::jsonb);
  v_count bigint;
  v_distinct bigint;
  v_payer_sum bigint;
  v_participant_sum bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  select e.created_by, e.group_id, e.version, e.deleted_at
  into v_created_by, v_old_group, v_version, v_deleted_at
  from public.expenses e
  where e.id = p_expense
  for update;

  if v_created_by is null then
    raise exception 'Expense not found' using errcode = 'PT404';
  end if;
  if v_deleted_at is not null then
    raise exception 'This expense is deleted' using errcode = 'PT409';
  end if;
  if v_created_by <> v_uid
     and not (v_old_group is not null and public.is_group_admin(v_old_group)) then
    raise exception 'You cannot edit this expense' using errcode = 'PT403';
  end if;
  if p_expected_version is null or v_version <> p_expected_version then
    raise exception 'This expense was changed by someone else' using errcode = 'PT409';
  end if;

  v_before := public.expense_snapshot(p_expense);

  v_group := nullif(p_payload ->> 'group_id', '')::uuid;
  v_amount := nullif(p_payload ->> 'amount_minor', '')::bigint;
  v_currency := coalesce(nullif(p_payload ->> 'currency', ''), 'INR')::char(3);
  v_method := nullif(p_payload ->> 'split_method', '')::public.split_method;
  v_category := nullif(p_payload ->> 'category_id', '')::uuid;
  v_date := coalesce(nullif(p_payload ->> 'expense_date', '')::date, current_date);
  v_description := trim(coalesce(p_payload ->> 'description', ''));
  v_notes := nullif(trim(coalesce(p_payload ->> 'notes', '')), '');

  if v_amount is null or v_amount <= 0 or v_amount > 1000000000 then
    raise exception 'Amount must be between 1 paisa and 1 crore' using errcode = 'PT422';
  end if;
  if v_description = '' or char_length(v_description) > 200 then
    raise exception 'Description must be 1-200 characters' using errcode = 'PT422';
  end if;
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'Notes are too long' using errcode = 'PT422';
  end if;
  if v_method is null then
    raise exception 'A split method is required' using errcode = 'PT422';
  end if;
  if v_currency <> 'INR' then
    raise exception 'Only INR is supported in the MVP' using errcode = 'PT422';
  end if;
  if v_category is null or not exists (
    select 1 from public.expense_categories c where c.id = v_category
  ) then
    raise exception 'Category not found' using errcode = 'PT404';
  end if;

  if v_group is not null then
    select g.currency into v_group_currency
    from public.groups g
    where g.id = v_group and g.deleted_at is null;
    if v_group_currency is null then
      raise exception 'Group not found' using errcode = 'PT404';
    end if;
    if not public.is_group_member(v_group) then
      raise exception 'You are not a member of this group' using errcode = 'PT403';
    end if;
    if v_group_currency <> v_currency then
      raise exception 'Expense currency must match the group currency' using errcode = 'PT422';
    end if;
  end if;

  if jsonb_array_length(v_payers) = 0 or jsonb_array_length(v_participants) = 0 then
    raise exception 'At least one payer and one participant are required' using errcode = 'PT422';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_payers);
  select count(distinct (x ->> 'user_id')) into v_distinct from jsonb_array_elements(v_payers) x;
  if v_count <> v_distinct then
    raise exception 'A payer can only appear once' using errcode = 'PT422';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_participants);
  select count(distinct (x ->> 'user_id')) into v_distinct from jsonb_array_elements(v_participants) x;
  if v_count <> v_distinct then
    raise exception 'A participant can only appear once' using errcode = 'PT422';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_payers) x
    where (x ->> 'amount_minor') is null
       or (x ->> 'amount_minor')::bigint < 0
  ) then
    raise exception 'Payer amounts must be zero or positive' using errcode = 'PT422';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_participants) x
    where (x ->> 'owed_minor') is null
       or (x ->> 'owed_minor')::bigint < 0
  ) then
    raise exception 'Participant amounts must be zero or positive' using errcode = 'PT422';
  end if;

  select coalesce(sum((x ->> 'amount_minor')::bigint), 0) into v_payer_sum
  from jsonb_array_elements(v_payers) x;

  select coalesce(sum((x ->> 'owed_minor')::bigint), 0) into v_participant_sum
  from jsonb_array_elements(v_participants) x;

  if v_payer_sum <> v_amount or v_participant_sum <> v_amount then
    raise exception 'Payers and participants must add up to the total' using errcode = 'PT422';
  end if;

  perform public.assert_expense_members(v_group, v_payers, v_participants);

  update public.expenses
  set group_id = v_group,
      description = v_description,
      notes = v_notes,
      category_id = v_category,
      amount_minor = v_amount,
      currency = v_currency,
      split_method = v_method,
      expense_date = v_date,
      updated_by = v_uid,
      version = v_version + 1
  where id = p_expense;

  delete from public.expense_payers where expense_id = p_expense;
  delete from public.expense_participants where expense_id = p_expense;

  insert into public.expense_payers (expense_id, user_id, amount_minor)
  select p_expense, (x ->> 'user_id')::uuid, (x ->> 'amount_minor')::bigint
  from jsonb_array_elements(v_payers) x;

  insert into public.expense_participants (
    expense_id, user_id, owed_minor, percent_bp, share_units
  )
  select
    p_expense,
    (x ->> 'user_id')::uuid,
    (x ->> 'owed_minor')::bigint,
    nullif(x ->> 'percent_bp', '')::integer,
    nullif(x ->> 'share_units', '')::numeric
  from jsonb_array_elements(v_participants) x;

  perform public.assert_expense_allocations(p_expense);

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_group, v_uid, 'expense_updated', 'expense', p_expense,
    jsonb_build_object('description', v_description, 'amount_minor', v_amount)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (v_uid, 'expense.updated', 'expense', p_expense, v_before, public.expense_snapshot(p_expense));
end;
$$;

create or replace function public.delete_expense(
  p_expense uuid,
  p_expected_version integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_created_by uuid;
  v_group uuid;
  v_version integer;
  v_deleted_at timestamptz;
  v_before jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  select e.created_by, e.group_id, e.version, e.deleted_at
  into v_created_by, v_group, v_version, v_deleted_at
  from public.expenses e
  where e.id = p_expense
  for update;

  if v_created_by is null then
    raise exception 'Expense not found' using errcode = 'PT404';
  end if;
  if v_deleted_at is not null then
    raise exception 'This expense is already deleted' using errcode = 'PT409';
  end if;
  if v_created_by <> v_uid
     and not (v_group is not null and public.is_group_admin(v_group)) then
    raise exception 'You cannot delete this expense' using errcode = 'PT403';
  end if;
  if p_expected_version is null or v_version <> p_expected_version then
    raise exception 'This expense was changed by someone else' using errcode = 'PT409';
  end if;

  v_before := public.expense_snapshot(p_expense);

  update public.expenses
  set deleted_at = now(),
      deleted_by = v_uid,
      updated_by = v_uid,
      version = v_version + 1
  where id = p_expense;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_group, v_uid, 'expense_deleted', 'expense', p_expense,
    jsonb_build_object('deleted', true)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (v_uid, 'expense.deleted', 'expense', p_expense, v_before, public.expense_snapshot(p_expense));
end;
$$;

create or replace function public.get_expense_history(p_expense uuid)
returns table (
  action text,
  changed_at timestamptz,
  actor_id uuid,
  before jsonb,
  after jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.action, a.created_at, a.actor_id, a.before, a.after
  from public.audit_log a
  where a.entity = 'expense'
    and a.entity_id = p_expense
    and public.can_see_expense(p_expense)
  order by a.created_at desc;
$$;

revoke all on function public.assert_expense_members(uuid, jsonb, jsonb) from public;
revoke all on function public.assert_expense_allocations(uuid) from public;
revoke all on function public.expense_snapshot(uuid) from public;
revoke all on function public.create_expense(jsonb, uuid) from public;
revoke all on function public.update_expense(uuid, jsonb, integer) from public;
revoke all on function public.delete_expense(uuid, integer) from public;
revoke all on function public.get_expense_history(uuid) from public;

grant execute on function public.create_expense(jsonb, uuid) to authenticated;
grant execute on function public.update_expense(uuid, jsonb, integer) to authenticated;
grant execute on function public.delete_expense(uuid, integer) to authenticated;
grant execute on function public.get_expense_history(uuid) to authenticated;
