-- SplitIt: settlements, optional confirmation, disputes, voiding and UPI details
-- A recorded settlement affects balances immediately; only voiding removes it.

create or replace function public.set_payment_details(p_upi_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_upi text := nullif(trim(coalesce(p_upi_id, '')), '');
  v_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  if v_upi is not null and (
    v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,64}$'
  ) then
    raise exception 'Enter a valid UPI ID such as name@bank' using errcode = 'PT422';
  end if;

  select p.display_name into v_name from public.profiles p where p.id = v_uid;

  insert into public.payment_details (user_id, upi_id, payee_name)
  values (v_uid, v_upi, v_name)
  on conflict (user_id) do update
    set upi_id = excluded.upi_id,
        payee_name = excluded.payee_name,
        updated_at = now();

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (
    v_uid, 'payment_details.updated', 'profile', v_uid,
    jsonb_build_object('upi_id_set', v_upi is not null)
  );
end;
$$;

create or replace function public.record_settlement(
  p_group uuid,
  p_from uuid,
  p_to uuid,
  p_amount bigint,
  p_method public.settlement_method default 'upi',
  p_settled_on date default current_date,
  p_note text default null,
  p_payer_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_reference text := nullif(trim(coalesce(p_payer_reference, '')), '');
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'A settlement needs two different people' using errcode = 'PT422';
  end if;
  if v_uid <> p_from and v_uid <> p_to then
    raise exception 'Only a party to the settlement can record it' using errcode = 'PT403';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'Amount must be between 1 paisa and 1 crore' using errcode = 'PT422';
  end if;
  if p_settled_on is null or p_settled_on > current_date + 1
     or p_settled_on < current_date - interval '5 years' then
    raise exception 'Settlement date is outside the allowed range' using errcode = 'PT422';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Note is too long' using errcode = 'PT422';
  end if;
  if v_reference is not null and char_length(v_reference) > 200 then
    raise exception 'Payment reference is too long' using errcode = 'PT422';
  end if;

  if p_group is not null then
    if not exists (
      select 1 from public.groups g
      where g.id = p_group and g.deleted_at is null
    ) then
      raise exception 'Group not found' using errcode = 'PT404';
    end if;
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = p_group and gm.user_id = p_from and gm.left_at is null
    ) or not exists (
      select 1 from public.group_members gm
      where gm.group_id = p_group and gm.user_id = p_to and gm.left_at is null
    ) then
      raise exception 'Both people must be active members of the group' using errcode = 'PT422';
    end if;
  else
    if not public.are_friends(
      case when v_uid = p_from then p_to else p_from end
    ) then
      raise exception 'Friend settlements require an accepted friendship' using errcode = 'PT403';
    end if;
  end if;

  insert into public.settlements (
    group_id, from_user_id, to_user_id, amount_minor, currency,
    method, status, verification, note, settled_on, recorded_by, payer_reference
  )
  values (
    p_group, p_from, p_to, p_amount, 'INR',
    coalesce(p_method, 'upi'), 'pending', 'user_reported', v_note,
    p_settled_on, v_uid, v_reference
  )
  returning id into v_id;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    p_group, v_uid, 'settlement_recorded', 'settlement', v_id,
    jsonb_build_object('from_user', p_from, 'to_user', p_to, 'amount_minor', p_amount)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (
    v_uid, 'settlement.recorded', 'settlement', v_id,
    jsonb_build_object(
      'from_user', p_from, 'to_user', p_to, 'amount_minor', p_amount,
      'method', p_method, 'status', 'pending', 'verification', 'user_reported'
    )
  );

  return v_id;
end;
$$;

create or replace function public.confirm_settlement(p_settlement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.settlements%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  select * into v_row
  from public.settlements s
  where s.id = p_settlement
  for update;

  if not found then
    raise exception 'Settlement not found' using errcode = 'PT404';
  end if;
  if v_uid <> v_row.from_user_id and v_uid <> v_row.to_user_id then
    raise exception 'Only a party to the settlement can confirm it' using errcode = 'PT403';
  end if;
  if v_uid = v_row.recorded_by then
    raise exception 'The counterparty must confirm this settlement' using errcode = 'PT409';
  end if;
  if v_row.status <> 'pending' then
    raise exception 'Only a pending settlement can be confirmed' using errcode = 'PT409';
  end if;

  update public.settlements
  set status = 'confirmed',
      verification = 'recipient_confirmed',
      confirmed_at = now(),
      confirmed_by = v_uid
  where id = p_settlement;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_row.group_id, v_uid, 'settlement_confirmed', 'settlement', p_settlement,
    jsonb_build_object('amount_minor', v_row.amount_minor)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    v_uid, 'settlement.confirmed', 'settlement', p_settlement,
    to_jsonb(v_row),
    jsonb_build_object('status', 'confirmed', 'verification', 'recipient_confirmed')
  );
end;
$$;

create or replace function public.dispute_settlement(p_settlement uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_row public.settlements%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if v_reason is null or char_length(v_reason) > 1000 then
    raise exception 'A dispute reason is required' using errcode = 'PT422';
  end if;

  select * into v_row
  from public.settlements s
  where s.id = p_settlement
  for update;

  if not found then
    raise exception 'Settlement not found' using errcode = 'PT404';
  end if;
  if v_uid <> v_row.from_user_id and v_uid <> v_row.to_user_id then
    raise exception 'Only a party to the settlement can dispute it' using errcode = 'PT403';
  end if;
  if v_uid = v_row.recorded_by then
    raise exception 'The counterparty must dispute this settlement' using errcode = 'PT409';
  end if;
  if v_row.status not in ('pending', 'confirmed') then
    raise exception 'This settlement cannot be disputed' using errcode = 'PT409';
  end if;

  update public.settlements
  set status = 'disputed',
      disputed_at = now(),
      disputed_by = v_uid,
      dispute_reason = v_reason
  where id = p_settlement;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_row.group_id, v_uid, 'settlement_disputed', 'settlement', p_settlement,
    jsonb_build_object('reason', v_reason)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    v_uid, 'settlement.disputed', 'settlement', p_settlement,
    to_jsonb(v_row),
    jsonb_build_object('status', 'disputed', 'reason', v_reason)
  );
end;
$$;

create or replace function public.void_settlement(p_settlement uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_row public.settlements%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if v_reason is null or char_length(v_reason) > 1000 then
    raise exception 'A void reason is required' using errcode = 'PT422';
  end if;

  select * into v_row
  from public.settlements s
  where s.id = p_settlement
  for update;

  if not found then
    raise exception 'Settlement not found' using errcode = 'PT404';
  end if;
  if v_uid <> v_row.from_user_id and v_uid <> v_row.to_user_id then
    raise exception 'Only a party to the settlement can void it' using errcode = 'PT403';
  end if;
  if v_row.status = 'voided' then
    raise exception 'This settlement is already voided' using errcode = 'PT409';
  end if;

  update public.settlements
  set status = 'voided',
      voided_at = now(),
      voided_by = v_uid,
      void_reason = v_reason
  where id = p_settlement;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (
    v_row.group_id, v_uid, 'settlement_voided', 'settlement', p_settlement,
    jsonb_build_object('reason', v_reason)
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    v_uid, 'settlement.voided', 'settlement', p_settlement,
    to_jsonb(v_row),
    jsonb_build_object('status', 'voided', 'reason', v_reason)
  );
end;
$$;

revoke all on function public.set_payment_details(text) from public;
revoke all on function public.record_settlement(uuid, uuid, uuid, bigint, public.settlement_method, date, text, text) from public;
revoke all on function public.confirm_settlement(uuid) from public;
revoke all on function public.dispute_settlement(uuid, text) from public;
revoke all on function public.void_settlement(uuid, text) from public;

grant execute on function public.set_payment_details(text) to authenticated;
grant execute on function public.record_settlement(uuid, uuid, uuid, bigint, public.settlement_method, date, text, text) to authenticated;
grant execute on function public.confirm_settlement(uuid) to authenticated;
grant execute on function public.dispute_settlement(uuid, text) to authenticated;
grant execute on function public.void_settlement(uuid, text) to authenticated;
