-- SplitIt: in-app notifications created by database triggers.
-- Email/push delivery remains deferred.

create or replace function public.notify_user(
  p_user uuid,
  p_actor uuid,
  p_type text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_user = p_actor then
    return;
  end if;

  insert into public.notifications (user_id, type, title, body, data)
  values (
    p_user,
    left(p_type, 60),
    left(p_title, 200),
    p_body,
    coalesce(p_data, '{}'::jsonb)
  );
end;
$$;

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
    v_actor := coalesce((select auth.uid()), new.created_by);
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
    v_actor := coalesce((select auth.uid()), new.updated_by);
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

create trigger expenses_notify
  after insert or update on public.expenses
  for each row execute function public.notify_expense_change();

create or replace function public.notify_settlement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_actor_name text;
  v_other uuid;
  v_type text;
  v_title text;
  v_amount text;
begin
  if tg_op = 'INSERT' then
    v_actor := coalesce((select auth.uid()), new.recorded_by);
    v_type := 'settlement_recorded';
    v_title := 'Payment recorded';
  elsif new.status is distinct from old.status then
    if new.status = 'confirmed' then
      v_type := 'settlement_confirmed';
      v_title := 'Payment confirmed';
      v_actor := coalesce((select auth.uid()), new.confirmed_by);
    elsif new.status = 'disputed' then
      v_type := 'settlement_disputed';
      v_title := 'Payment disputed';
      v_actor := coalesce((select auth.uid()), new.disputed_by);
    elsif new.status = 'voided' then
      v_type := 'settlement_voided';
      v_title := 'Payment voided';
      v_actor := coalesce((select auth.uid()), new.voided_by);
    else
      return new;
    end if;
  else
    return new;
  end if;

  v_other := case when v_actor = new.from_user_id then new.to_user_id else new.from_user_id end;
  if v_other = v_actor then
    v_other := new.to_user_id;
  end if;

  select display_name into v_actor_name from public.profiles where id = v_actor;
  v_actor_name := coalesce(v_actor_name, 'Someone');
  v_amount := '₹' || to_char((new.amount_minor / 100.0), 'FM999999999990.00');

  perform public.notify_user(
    v_other, v_actor, v_type, v_title,
    format('%s: %s.', v_actor_name, v_amount),
    jsonb_build_object(
      'settlement_id', new.id,
      'group_id', new.group_id,
      'other_user_id', v_other,
      'amount_minor', new.amount_minor
    )
  );

  return new;
end;
$$;

create trigger settlements_notify
  after insert or update of status on public.settlements
  for each row execute function public.notify_settlement_change();

create or replace function public.notify_friendship_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_actor_name text;
  v_other uuid;
  v_type text;
  v_title text;
  v_body text;
begin
  if tg_op = 'INSERT' then
    v_actor := coalesce((select auth.uid()), new.requester_id);
    v_other := new.addressee_id;
    if new.status <> 'pending' then
      return new;
    end if;
    v_type := 'friend_request';
    v_title := 'New friend request';
  elsif new.status is distinct from old.status then
    v_actor := coalesce((select auth.uid()), new.addressee_id);
    v_other := case when v_actor = new.requester_id then new.addressee_id else new.requester_id end;
    if new.status = 'accepted' then
      v_type := 'friend_accepted';
      v_title := 'Friend request accepted';
    elsif new.status = 'rejected' then
      v_type := 'friend_rejected';
      v_title := 'Friend request rejected';
    elsif new.status = 'cancelled' then
      v_type := 'friend_cancelled';
      v_title := 'Friend request cancelled';
    else
      return new;
    end if;
  else
    return new;
  end if;

  select display_name into v_actor_name from public.profiles where id = v_actor;
  v_actor_name := coalesce(v_actor_name, 'Someone');
  v_body := format('%s: %s.', v_actor_name, v_title);

  perform public.notify_user(
    v_other, v_actor, v_type, v_title, v_body,
    jsonb_build_object('friendship_id', new.id)
  );

  return new;
end;
$$;

create trigger friendships_notify
  after insert or update of status on public.friendships
  for each row execute function public.notify_friendship_change();

create or replace function public.notify_group_member_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := coalesce(new.invited_by, (select auth.uid()));
  v_actor_name text;
  v_group_name text;
begin
  select name into v_group_name from public.groups where id = new.group_id;
  select display_name into v_actor_name from public.profiles where id = v_actor;
  v_actor_name := coalesce(v_actor_name, 'Someone');

  perform public.notify_user(
    new.user_id, v_actor, 'group_member_added', 'Added to a group',
    format('%s added you to %s.', v_actor_name, coalesce(v_group_name, 'a group')),
    jsonb_build_object('group_id', new.group_id)
  );

  return new;
end;
$$;

create trigger group_members_notify
  after insert on public.group_members
  for each row execute function public.notify_group_member_added();

revoke all on function public.notify_user(uuid, uuid, text, text, text, jsonb) from public;
revoke all on function public.notify_expense_change() from public;
revoke all on function public.notify_settlement_change() from public;
revoke all on function public.notify_friendship_change() from public;
revoke all on function public.notify_group_member_added() from public;
