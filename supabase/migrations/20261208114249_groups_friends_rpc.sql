-- SplitIt: groups, friendships and member management RPCs
-- Writes are atomic and authorised inside Postgres.

-- Pending requests may see names/avatars to decide, but never payment details.
create or replace function public.can_view_profile(p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_target = (select auth.uid())
    or public.are_friends(p_target)
    or exists (
      select 1
      from public.friendships f
      where f.status = 'pending'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = p_target)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = p_target)
        )
    )
    or exists (
      select 1
      from public.group_members me
      join public.group_members them on them.group_id = me.group_id
      where me.user_id = (select auth.uid())
        and me.left_at is null
        and them.user_id = p_target
        and them.left_at is null
    );
$$;

create or replace function public.can_view_payment_details(p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_target = (select auth.uid())
    or public.are_friends(p_target)
    or exists (
      select 1
      from public.group_members me
      join public.group_members them on them.group_id = me.group_id
      where me.user_id = (select auth.uid())
        and me.left_at is null
        and them.user_id = p_target
        and them.left_at is null
    );
$$;

create or replace function public.search_users(p_query text)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  email_masked text,
  is_friend boolean,
  request_pending boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select lower(left(trim(coalesce(p_query, '')), 100)) as term
  )
  select
    p.id,
    p.display_name,
    p.avatar_url,
    left(split_part(p.email, '@', 1), 2) || '***@' || split_part(p.email, '@', 2),
    exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = p.id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = p.id)
        )
    ),
    exists (
      select 1 from public.friendships f
      where f.status = 'pending'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = p.id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = p.id)
        )
    )
  from public.profiles p, q
  where p.deleted_at is null
    and p.id <> (select auth.uid())
    and char_length(q.term) >= 2
    and (
      lower(p.email) = q.term
      or p.display_name ilike q.term || '%'
    )
    and not exists (
      select 1 from public.friendships f
      where f.status = 'blocked'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = p.id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = p.id)
        )
    )
  order by
    case when lower(p.email) = q.term then 0 else 1 end,
    p.display_name
  limit 10;
$$;

create or replace function public.create_group(
  p_name text,
  p_description text default null,
  p_category public.group_category default 'general',
  p_member_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_group_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_description text := nullif(trim(coalesce(p_description, '')), '');
  v_member uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'Group name must be 1-120 characters' using errcode = 'PT422';
  end if;
  if v_description is not null and char_length(v_description) > 1000 then
    raise exception 'Group description is too long' using errcode = 'PT422';
  end if;

  insert into public.groups (name, description, category, currency, created_by)
  values (v_name, v_description, coalesce(p_category, 'general'), 'INR', v_uid)
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, v_uid, 'owner');

  foreach v_member in array coalesce(p_member_ids, '{}'::uuid[])
  loop
    if v_member = v_uid then
      continue;
    end if;
    if not exists (
      select 1 from public.profiles p
      where p.id = v_member and p.deleted_at is null
    ) then
      raise exception 'A selected member does not exist' using errcode = 'PT404';
    end if;
    if not public.are_friends(v_member) then
      raise exception 'You can only add accepted friends' using errcode = 'PT403';
    end if;
    insert into public.group_members (group_id, user_id, role, invited_by)
    values (v_group_id, v_member, 'member', v_uid)
    on conflict (group_id, user_id) do nothing;
  end loop;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (v_group_id, v_uid, 'group_created', 'group', v_group_id, jsonb_build_object('name', v_name));

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.created', 'group', v_group_id, jsonb_build_object('name', v_name));

  return v_group_id;
end;
$$;

create or replace function public.add_group_members(
  p_group uuid,
  p_user_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member uuid;
  v_added integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if not public.is_group_admin(p_group) then
    raise exception 'Only owners and admins can add members' using errcode = 'PT403';
  end if;
  if not exists (
    select 1 from public.groups g where g.id = p_group and g.deleted_at is null
  ) then
    raise exception 'Group not found' using errcode = 'PT404';
  end if;

  foreach v_member in array coalesce(p_user_ids, '{}'::uuid[])
  loop
    if v_member = v_uid then
      continue;
    end if;
    if not public.are_friends(v_member) then
      raise exception 'You can only add accepted friends' using errcode = 'PT403';
    end if;
    if exists (
      select 1 from public.group_members gm
      where gm.group_id = p_group and gm.user_id = v_member and gm.left_at is null
    ) then
      continue;
    end if;

    insert into public.group_members (group_id, user_id, role, invited_by)
    values (p_group, v_member, 'member', v_uid)
    on conflict (group_id, user_id) do update set left_at = null;

    v_added := v_added + 1;

    insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
    values (p_group, v_uid, 'member_joined', 'member', v_member, jsonb_build_object('user_id', v_member));
  end loop;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.members_added', 'group', p_group, jsonb_build_object('user_ids', p_user_ids));

  return v_added;
end;
$$;

create or replace function public.create_group_invite(p_group uuid)
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_token text;
  v_expires_at timestamptz;
  v_invite_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if not public.is_group_admin(p_group) then
    raise exception 'Only owners and admins can create invites' using errcode = 'PT403';
  end if;
  if not exists (
    select 1 from public.groups g where g.id = p_group and g.deleted_at is null
  ) then
    raise exception 'Group not found' using errcode = 'PT404';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires_at := now() + interval '7 days';

  insert into public.group_invitations (group_id, token_hash, invited_by, expires_at)
  values (p_group, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_uid, v_expires_at)
  returning id into v_invite_id;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.invite_created', 'group_invitation', v_invite_id, jsonb_build_object('group_id', p_group));

  return query select v_token, v_expires_at;
end;
$$;

create or replace function public.accept_group_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.group_invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  select i.*
  into v_invite
  from public.group_invitations i
  join public.groups g on g.id = i.group_id
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now()
    and g.deleted_at is null
  for update of i;

  if not found then
    raise exception 'Invitation is invalid or expired' using errcode = 'PT404';
  end if;

  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = v_invite.group_id and gm.user_id = v_uid and gm.left_at is null
  ) then
    insert into public.group_members (group_id, user_id, role, invited_by)
    values (v_invite.group_id, v_uid, 'member', v_invite.invited_by)
    on conflict (group_id, user_id) do update set left_at = null;

    insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
    values (v_invite.group_id, v_uid, 'member_joined', 'member', v_uid, jsonb_build_object('user_id', v_uid));
  end if;

  update public.group_invitations
  set accepted_at = now()
  where id = v_invite.id;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.invite_accepted', 'group', v_invite.group_id, jsonb_build_object('invite_id', v_invite.id));

  return v_invite.group_id;
end;
$$;

create or replace function public.get_my_group_summaries()
returns table (
  group_id uuid,
  name text,
  category public.group_category,
  currency char(3),
  member_count integer,
  my_role public.member_role,
  my_net_minor bigint,
  last_activity_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    g.id,
    g.name,
    g.category,
    g.currency,
    (
      select count(*)::integer
      from public.group_members gm
      where gm.group_id = g.id and gm.left_at is null
    ),
    me.role,
    coalesce(
      (
        select sum(l.delta_minor)::bigint
        from public.v_ledger_entries l
        where l.group_id = g.id and l.user_id = (select auth.uid())
      ),
      0::bigint
    ),
    greatest(
      g.updated_at,
      coalesce(
        (select max(a.created_at) from public.activity_events a where a.group_id = g.id),
        g.updated_at
      )
    )
  from public.groups g
  join public.group_members me
    on me.group_id = g.id
   and me.user_id = (select auth.uid())
   and me.left_at is null
  where g.deleted_at is null
  order by 8 desc, g.name;
$$;

create or replace function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if not public.is_group_member(p_group) then
    raise exception 'Group not found' using errcode = 'PT404';
  end if;

  update public.group_members
  set left_at = now()
  where group_id = p_group and user_id = v_uid and left_at is null;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (p_group, v_uid, 'member_left', 'member', v_uid, jsonb_build_object('user_id', v_uid));

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.left', 'group', p_group, null);
end;
$$;

create or replace function public.remove_group_member(p_group uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.member_role;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if p_user = v_uid then
    raise exception 'Use leave_group for your own membership' using errcode = 'PT422';
  end if;
  if not public.is_group_admin(p_group) then
    raise exception 'Only owners and admins can remove members' using errcode = 'PT403';
  end if;

  select gm.role into v_role
  from public.group_members gm
  where gm.group_id = p_group and gm.user_id = p_user and gm.left_at is null;

  if v_role is null then
    raise exception 'Member not found' using errcode = 'PT404';
  end if;

  if v_role = 'owner' and not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group and gm.user_id = v_uid and gm.role = 'owner' and gm.left_at is null
  ) then
    raise exception 'Only an owner can remove an owner' using errcode = 'PT403';
  end if;

  update public.group_members
  set left_at = now()
  where group_id = p_group and user_id = p_user and left_at is null;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (p_group, v_uid, 'member_left', 'member', p_user, jsonb_build_object('user_id', p_user, 'removed_by', v_uid));

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.member_removed', 'group', p_group, jsonb_build_object('user_id', p_user));
end;
$$;

create or replace function public.update_group(
  p_group uuid,
  p_name text default null,
  p_description text default null,
  p_category public.group_category default null,
  p_simplify boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;
  if not public.is_group_admin(p_group) then
    raise exception 'Only owners and admins can update a group' using errcode = 'PT403';
  end if;

  v_name := nullif(trim(coalesce(p_name, '')), '');
  if p_name is not null and (v_name is null or char_length(v_name) > 120) then
    raise exception 'Group name must be 1-120 characters' using errcode = 'PT422';
  end if;
  if p_description is not null and char_length(p_description) > 1000 then
    raise exception 'Group description is too long' using errcode = 'PT422';
  end if;

  update public.groups
  set name = coalesce(v_name, name),
      description = case
        when p_description is null then description
        else nullif(trim(p_description), '')
      end,
      category = coalesce(p_category, category),
      simplify_debts = coalesce(p_simplify, simplify_debts)
  where id = p_group and deleted_at is null;

  if not found then
    raise exception 'Group not found' using errcode = 'PT404';
  end if;

  insert into public.activity_events (group_id, actor_id, type, subject_type, subject_id, payload)
  values (p_group, v_uid, 'group_updated', 'group', p_group, '{}'::jsonb);

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'group.updated', 'group', p_group, jsonb_build_object('name', v_name));
end;
$$;

create or replace function public.remove_friend(p_other uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'PT401';
  end if;

  update public.friendships
  set status = 'cancelled', responded_at = now()
  where status in ('pending', 'accepted')
    and (
      (requester_id = v_uid and addressee_id = p_other)
      or (addressee_id = v_uid and requester_id = p_other)
    )
  returning id into v_id;

  if v_id is null then
    raise exception 'Friendship not found' using errcode = 'PT404';
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (v_uid, 'friend.removed', 'friendship', v_id, jsonb_build_object('other_user', p_other));
end;
$$;

-- Grants
revoke all on function public.search_users(text) from public;
revoke all on function public.create_group(text, text, public.group_category, uuid[]) from public;
revoke all on function public.add_group_members(uuid, uuid[]) from public;
revoke all on function public.create_group_invite(uuid) from public;
revoke all on function public.accept_group_invite(text) from public;
revoke all on function public.get_my_group_summaries() from public;
revoke all on function public.leave_group(uuid) from public;
revoke all on function public.remove_group_member(uuid, uuid) from public;
revoke all on function public.update_group(uuid, text, text, public.group_category, boolean) from public;
revoke all on function public.remove_friend(uuid) from public;

grant execute on function public.search_users(text) to authenticated;
grant execute on function public.create_group(text, text, public.group_category, uuid[]) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.create_group_invite(uuid) to authenticated;
grant execute on function public.accept_group_invite(text) to authenticated;
grant execute on function public.get_my_group_summaries() to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.update_group(uuid, text, text, public.group_category, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
