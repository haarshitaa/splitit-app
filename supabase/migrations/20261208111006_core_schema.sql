-- SplitIt: core identity, friendships and groups
-- Milestone 2 - schema v1

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.friendship_status as enum ('pending', 'accepted', 'rejected', 'cancelled', 'blocked');
create type public.group_category as enum ('home', 'trip', 'couple', 'event', 'general', 'other');
create type public.member_role as enum ('owner', 'admin', 'member');

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.currencies (
  code char(3) primary key,
  minor_units smallint not null check (minor_units between 0 and 4),
  symbol text not null
);

-- ---------------------------------------------------------------------------
-- Profiles and settings
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_url text,
  default_currency char(3) not null default 'INR' references public.currencies (code),
  timezone text not null default 'Asia/Kolkata',
  email_verified_at timestamptz,
  onboarded_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_lowercase check (email = lower(email))
);

create unique index profiles_email_unique on public.profiles (lower(email));
create index profiles_active_idx on public.profiles (id) where deleted_at is null;

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  simplify_default boolean not null default true,
  locale text not null default 'en-IN',
  notify_email boolean not null default true,
  notify_in_app boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payment_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  upi_id text,
  payee_name text,
  updated_at timestamptz not null default now(),
  constraint payment_details_upi_format check (
    upi_id is null
    or upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z]{2,64}$'
  )
);

-- ---------------------------------------------------------------------------
-- Categories, friendships and groups
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null,
  icon text not null,
  is_system boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint friendships_not_self check (requester_id <> addressee_id)
);

create unique index friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  category public.group_category not null default 'general',
  currency char(3) not null default 'INR' references public.currencies (code),
  simplify_debts boolean not null default true,
  created_by uuid not null references public.profiles (id) on delete restrict,
  cover_url text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index groups_created_by_idx on public.groups (created_by);
create index groups_active_idx on public.groups (id) where deleted_at is null;

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  invited_by uuid references public.profiles (id) on delete set null,
  left_at timestamptz,
  primary key (group_id, user_id)
);

create index group_members_user_active_idx on public.group_members (user_id) where left_at is null;
create index group_members_group_active_idx on public.group_members (group_id) where left_at is null;

create table public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  token_hash text not null unique,
  invited_email text,
  invited_user_id uuid references public.profiles (id) on delete set null,
  invited_by uuid not null references public.profiles (id) on delete restrict,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint group_invitations_email_lowercase check (
    invited_email is null or invited_email = lower(invited_email)
  )
);

create unique index group_invitations_active_user_unique
  on public.group_invitations (group_id, invited_user_id)
  where accepted_at is null and revoked_at is null and invited_user_id is not null;
create index group_invitations_group_idx on public.group_invitations (group_id);

-- ---------------------------------------------------------------------------
-- Timestamps and auth synchronisation
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

create trigger payment_details_set_updated_at
  before update on public.payment_details
  for each row execute function public.set_updated_at();

create trigger friendships_set_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

create trigger groups_set_updated_at
  before update on public.groups
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name text;
begin
  v_email := lower(coalesce(new.email, new.id::text || '@missing.local'));
  v_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    split_part(v_email, '@', 1),
    'SplitIt user'
  );

  insert into public.profiles (id, email, display_name, email_verified_at)
  values (new.id, v_email, left(v_name, 80), new.email_confirmed_at)
  on conflict (id) do update
    set email = excluded.email,
        email_verified_at = coalesce(public.profiles.email_verified_at, excluded.email_verified_at);

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create or replace function public.sync_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = lower(coalesce(new.email, public.profiles.email)),
      email_verified_at = coalesce(public.profiles.email_verified_at, new.email_confirmed_at)
  where id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger on_auth_user_updated
  after update of email, email_confirmed_at on auth.users
  for each row execute function public.sync_auth_user();

-- ---------------------------------------------------------------------------
-- Group ownership safety
-- ---------------------------------------------------------------------------

create or replace function public.prevent_last_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.role <> 'owner')) then
    if not exists (
      select 1
      from public.group_members gm
      where gm.group_id = old.group_id
        and gm.user_id <> old.user_id
        and gm.role = 'owner'
        and gm.left_at is null
    ) then
      raise exception 'A group must have at least one owner'
        using errcode = 'PT409';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger group_members_prevent_last_owner
  before update or delete on public.group_members
  for each row execute function public.prevent_last_owner();

-- ---------------------------------------------------------------------------
-- Authorisation helpers (security definer avoids recursive RLS)
-- ---------------------------------------------------------------------------

create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group
      and gm.user_id = (select auth.uid())
      and gm.left_at is null
  );
$$;

create or replace function public.is_group_admin(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group
      and gm.user_id = (select auth.uid())
      and gm.left_at is null
      and gm.role in ('owner', 'admin')
  );
$$;

create or replace function public.are_friends(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = (select auth.uid()) and f.addressee_id = p_other)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = p_other)
      )
  );
$$;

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
  select public.can_view_profile(p_target);
$$;

create or replace function public.get_invite_preview(p_token text)
returns table (group_name text, member_count integer, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.name,
    (
      select count(*)::integer
      from public.group_members gm
      where gm.group_id = g.id and gm.left_at is null
    ),
    i.expires_at
  from public.group_invitations i
  join public.groups g on g.id = i.group_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now()
    and g.deleted_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Safe profile projection (never exposes email)
-- ---------------------------------------------------------------------------

create view public.public_profiles
with (security_invoker = false)
as
select p.id, p.display_name, p.avatar_url, p.created_at
from public.profiles p
where public.can_view_profile(p.id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.currencies enable row level security;
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.payment_details enable row level security;
alter table public.expense_categories enable row level security;
alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invitations enable row level security;

create policy currencies_select_authenticated
  on public.currencies for select to authenticated
  using (true);

create policy expense_categories_select_authenticated
  on public.expense_categories for select to authenticated
  using (true);

create policy profiles_select_self
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy user_settings_select_self
  on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_settings_insert_self
  on public.user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_settings_update_self
  on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy payment_details_select_visible
  on public.payment_details for select to authenticated
  using (public.can_view_payment_details(user_id));

create policy payment_details_insert_self
  on public.payment_details for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy payment_details_update_self
  on public.payment_details for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy friendships_select_party
  on public.friendships for select to authenticated
  using (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

create policy friendships_insert_requester
  on public.friendships for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and addressee_id <> (select auth.uid())
    and status = 'pending'
  );

create policy friendships_update_party
  on public.friendships for update to authenticated
  using (
    status = 'pending'
    and (
      requester_id = (select auth.uid())
      or addressee_id = (select auth.uid())
    )
  )
  with check (
    (addressee_id = (select auth.uid()) and status in ('accepted', 'rejected'))
    or (requester_id = (select auth.uid()) and status = 'cancelled')
  );

create policy groups_select_member
  on public.groups for select to authenticated
  using (public.is_group_member(id));

create policy group_members_select_member
  on public.group_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_group_member(group_id)
  );

create policy group_invitations_select_admin_or_invitee
  on public.group_invitations for select to authenticated
  using (
    public.is_group_admin(group_id)
    or invited_user_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Privileges (writes to groups/expenses stay RPC-only)
-- ---------------------------------------------------------------------------

grant select on public.currencies, public.expense_categories to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, default_currency, timezone, onboarded_at)
  on public.profiles to authenticated;
grant select, insert, update on public.user_settings to authenticated;
grant select, insert, update on public.payment_details to authenticated;
grant select, insert on public.friendships to authenticated;
grant update (status, responded_at) on public.friendships to authenticated;
grant select on public.groups, public.group_members, public.group_invitations to authenticated;
grant select on public.public_profiles to authenticated;

revoke all on public.public_profiles from anon;

-- Helper execution
revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_group_admin(uuid) from public;
revoke all on function public.are_friends(uuid) from public;
revoke all on function public.can_view_profile(uuid) from public;
revoke all on function public.can_view_payment_details(uuid) from public;
revoke all on function public.get_invite_preview(text) from public;

grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_admin(uuid) to authenticated;
grant execute on function public.are_friends(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.can_view_payment_details(uuid) to authenticated;
grant execute on function public.get_invite_preview(text) to anon, authenticated;
