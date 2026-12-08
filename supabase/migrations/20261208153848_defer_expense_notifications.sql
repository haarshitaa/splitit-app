-- Expense child rows are inserted after the expense header. Defer notifications
-- so recipients are resolved from payers/participants at transaction commit.

drop trigger if exists expenses_notify on public.expenses;

create or replace function public.notify_expense_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_actor_name text;
  v_type text;
  v_title text;
  v_body text;
  v_amount text;
  v_group_name text;
  v_user uuid;
begin
  if tg_op = 'INSERT' then
    v_actor := new.created_by;
    v_type := 'expense_created';
    v_title := 'New expense';
  else
    if new.deleted_at is not null and old.deleted_at is null then
      v_type := 'expense_deleted';
      v_title := 'Expense deleted';
    elsif new.deleted_at is null and (
      new.amount_minor <> old.amount_minor
      or new.description <> old.description
      or new.split_method <> old.split_method
      or new.expense_date <> old.expense_date
    ) then
      v_type := 'expense_updated';
      v_title := 'Expense updated';
    else
      return new;
    end if;
    v_actor := new.updated_by;
  end if;

  select display_name into v_actor_name from public.profiles where id = v_actor;
  v_actor_name := coalesce(v_actor_name, 'Someone');
  v_amount := '₹' || to_char((new.amount_minor / 100.0), 'FM999999999990.00');

  if new.group_id is not null then
    select name into v_group_name from public.groups where id = new.group_id;
    v_body := format('%s %s "%s" in %s.', v_actor_name, replace(v_type, 'expense_', ''), new.description, coalesce(v_group_name, 'a group'));
  else
    v_body := format('%s %s "%s".', v_actor_name, replace(v_type, 'expense_', ''), new.description);
  end if;

  if new.group_id is not null then
    for v_user in
      select gm.user_id
      from public.group_members gm
      where gm.group_id = new.group_id
        and gm.left_at is null
        and gm.user_id <> coalesce(v_actor, '00000000-0000-0000-0000-000000000000'::uuid)
    loop
      perform public.notify_user(
        v_user, v_actor, v_type, v_title,
        format('%s (%s)', v_body, v_amount),
        jsonb_build_object('expense_id', new.id, 'group_id', new.group_id)
      );
    end loop;
  else
    for v_user in
      select distinct user_id
      from (
        select p.user_id from public.expense_payers p where p.expense_id = new.id
        union
        select pt.user_id from public.expense_participants pt where pt.expense_id = new.id
      ) people
      where people.user_id <> coalesce(v_actor, '00000000-0000-0000-0000-000000000000'::uuid)
    loop
      perform public.notify_user(
        v_user, v_actor, v_type, v_title,
        format('%s (%s)', v_body, v_amount),
        jsonb_build_object('expense_id', new.id, 'group_id', new.group_id)
      );
    end loop;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create constraint trigger expenses_notify
  after insert or update on public.expenses
  deferrable initially deferred
  for each row execute function public.notify_expense_change();

revoke all on function public.notify_expense_change() from public;
