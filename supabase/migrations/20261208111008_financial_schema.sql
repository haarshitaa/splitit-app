-- SplitIt: expenses, settlements and derived ledger
-- Milestone 2 - schema v1

create type public.split_method as enum ('equal', 'exact', 'percent', 'shares');
create type public.settlement_method as enum ('cash', 'upi', 'bank', 'card', 'other');
create type public.settlement_status as enum ('pending', 'confirmed', 'disputed', 'voided');
create type public.settlement_verification as enum ('user_reported', 'recipient_confirmed');
create type public.activity_type as enum (
  'expense_created',
  'expense_updated',
  'expense_deleted',
  'settlement_recorded',
  'settlement_confirmed',
  'settlement_disputed',
  'settlement_voided',
  'group_created',
  'group_updated',
  'member_joined',
  'member_left'
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups (id) on delete restrict,
  description text not null check (char_length(description) between 1 and 200),
  notes text check (char_length(notes) <= 2000),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 1000000000),
  currency char(3) not null default 'INR' references public.currencies (code),
  split_method public.split_method not null,
  expense_date date not null default current_date,
  created_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid not null references public.profiles (id) on delete restrict,
  version integer not null default 1 check (version > 0),
  client_request_id uuid,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_group_date_idx
  on public.expenses (group_id, expense_date desc)
  where deleted_at is null;
create index expenses_created_by_idx on public.expenses (created_by);
create index expenses_date_idx on public.expenses (expense_date desc);
create index expenses_category_idx on public.expenses (category_id);

create table public.expense_payers (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  amount_minor bigint not null check (amount_minor >= 0),
  created_at timestamptz not null default now(),
  unique (expense_id, user_id)
);

create index expense_payers_user_idx on public.expense_payers (user_id);

create table public.expense_participants (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  owed_minor bigint not null check (owed_minor >= 0),
  percent_bp integer check (percent_bp is null or percent_bp between 0 and 10000),
  share_units numeric(12, 4) check (share_units is null or share_units > 0),
  is_excluded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (expense_id, user_id)
);

create index expense_participants_user_idx on public.expense_participants (user_id);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups (id) on delete restrict,
  from_user_id uuid not null references public.profiles (id) on delete restrict,
  to_user_id uuid not null references public.profiles (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 1000000000),
  currency char(3) not null default 'INR' references public.currencies (code),
  method public.settlement_method not null default 'upi',
  status public.settlement_status not null default 'pending',
  verification public.settlement_verification not null default 'user_reported',
  payer_reference text check (payer_reference is null or char_length(payer_reference) <= 200),
  note text check (note is null or char_length(note) <= 1000),
  settled_on date not null default current_date,
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  disputed_at timestamptz,
  disputed_by uuid references public.profiles (id) on delete set null,
  dispute_reason text check (dispute_reason is null or char_length(dispute_reason) <= 1000),
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  void_reason text check (void_reason is null or char_length(void_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint settlements_not_self check (from_user_id <> to_user_id),
  constraint settlements_currency_inr check (currency = 'INR')
);

create index settlements_group_date_idx on public.settlements (group_id, settled_on desc);
create index settlements_from_idx on public.settlements (from_user_id);
create index settlements_to_idx on public.settlements (to_user_id);
create index settlements_status_idx on public.settlements (status);

create table public.expense_comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (char_length(body) between 1 and 2000),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expense_comments_expense_idx on public.expense_comments (expense_id, created_at);

create table public.expense_attachments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) <= 200),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index expense_attachments_expense_idx on public.expense_attachments (expense_id);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  type public.activity_type not null,
  subject_type text not null check (char_length(subject_type) between 1 and 40),
  subject_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_events_group_idx on public.activity_events (group_id, created_at desc);
create index activity_events_actor_idx on public.activity_events (actor_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (char_length(type) between 1 and 60),
  title text not null check (char_length(title) between 1 and 200),
  body text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  request_id text,
  created_at timestamptz not null default now()
);

create index audit_log_entity_idx on public.audit_log (entity, entity_id);

create table public.idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null,
  endpoint text not null,
  request_hash text not null,
  status integer not null default 200,
  response jsonb,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index idempotency_keys_expires_idx on public.idempotency_keys (expires_at);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create trigger settlements_set_updated_at
  before update on public.settlements
  for each row execute function public.set_updated_at();

create trigger expense_comments_set_updated_at
  before update on public.expense_comments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Expense validation
-- ---------------------------------------------------------------------------

create or replace function public.validate_expense_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_group_currency char(3);
begin
  if new.expense_date > current_date + 1
     or new.expense_date < current_date - interval '5 years' then
    raise exception 'Expense date is outside the allowed range'
      using errcode = 'PT422';
  end if;

  if new.group_id is not null then
    select g.currency
    into v_group_currency
    from public.groups g
    where g.id = new.group_id
      and g.deleted_at is null;

    if v_group_currency is null then
      raise exception 'Group not found'
        using errcode = 'PT404';
    end if;

    if v_group_currency <> new.currency then
      raise exception 'Expense currency must match the group currency'
        using errcode = 'PT422';
    end if;
  elsif new.currency <> 'INR' then
    raise exception 'Only INR is supported in the MVP'
      using errcode = 'PT422';
  end if;

  return new;
end;
$$;

create trigger expenses_validate_currency
  before insert or update of group_id, currency, expense_date on public.expenses
  for each row execute function public.validate_expense_currency();

create or replace function public.validate_group_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency <> old.currency
     and exists (
       select 1 from public.expenses e
       where e.group_id = new.id and e.deleted_at is null
     ) then
    raise exception 'Group currency cannot change after expenses exist'
      using errcode = 'PT409';
  end if;
  return new;
end;
$$;

create trigger groups_validate_currency
  before update of currency on public.groups
  for each row execute function public.validate_group_currency();

-- ---------------------------------------------------------------------------
-- Visibility helper
-- ---------------------------------------------------------------------------

create or replace function public.can_see_expense(p_expense uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.expenses e
    where e.id = p_expense
      and (
        e.created_by = (select auth.uid())
        or (e.group_id is not null and public.is_group_member(e.group_id))
        or exists (
          select 1 from public.expense_payers p
          where p.expense_id = e.id and p.user_id = (select auth.uid())
        )
        or exists (
          select 1 from public.expense_participants pt
          where pt.expense_id = e.id and pt.user_id = (select auth.uid())
        )
      )
  );
$$;

create or replace function public.assert_expense_totals(p_expense uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_payers bigint;
  v_participants bigint;
begin
  select e.amount_minor into v_total
  from public.expenses e
  where e.id = p_expense;

  if v_total is null then
    raise exception 'Expense not found' using errcode = 'PT404';
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_payers
  from public.expense_payers p where p.expense_id = p_expense;

  select coalesce(sum(pt.owed_minor), 0) into v_participants
  from public.expense_participants pt where pt.expense_id = p_expense;

  if v_payers <> v_total or v_participants <> v_total then
    raise exception 'Expense allocations do not sum to the total'
      using errcode = 'PT422';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_participants enable row level security;
alter table public.settlements enable row level security;
alter table public.expense_comments enable row level security;
alter table public.expense_attachments enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;
alter table public.idempotency_keys enable row level security;

create policy expenses_select_visible
  on public.expenses for select to authenticated
  using (public.can_see_expense(id));

create policy expense_payers_select_visible
  on public.expense_payers for select to authenticated
  using (public.can_see_expense(expense_id));

create policy expense_participants_select_visible
  on public.expense_participants for select to authenticated
  using (public.can_see_expense(expense_id));

create policy settlements_select_party
  on public.settlements for select to authenticated
  using (
    from_user_id = (select auth.uid())
    or to_user_id = (select auth.uid())
    or (group_id is not null and public.is_group_member(group_id))
  );

create policy expense_comments_select_visible
  on public.expense_comments for select to authenticated
  using (public.can_see_expense(expense_id));

create policy expense_comments_insert_author
  on public.expense_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.can_see_expense(expense_id)
  );

create policy expense_comments_update_author
  on public.expense_comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy expense_attachments_select_visible
  on public.expense_attachments for select to authenticated
  using (public.can_see_expense(expense_id));

create policy expense_attachments_insert_uploader
  on public.expense_attachments for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and public.can_see_expense(expense_id)
  );

create policy expense_attachments_update_uploader
  on public.expense_attachments for update to authenticated
  using (uploaded_by = (select auth.uid()))
  with check (uploaded_by = (select auth.uid()));

create policy activity_events_select_visible
  on public.activity_events for select to authenticated
  using (
    actor_id = (select auth.uid())
    or (group_id is not null and public.is_group_member(group_id))
  );

create policy notifications_select_self
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_self
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- audit_log and idempotency_keys intentionally have no client policies.

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

grant select on public.expenses, public.expense_payers, public.expense_participants
  to authenticated;
grant select on public.settlements, public.activity_events to authenticated;
grant select, insert on public.expense_comments to authenticated;
grant update (body, deleted_at) on public.expense_comments to authenticated;
grant select, insert on public.expense_attachments to authenticated;
grant update (file_name, mime_type, size_bytes, deleted_at) on public.expense_attachments to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke all on public.audit_log from anon, authenticated;
revoke all on public.idempotency_keys from anon, authenticated;

revoke all on function public.can_see_expense(uuid) from public;
revoke all on function public.assert_expense_totals(uuid) from public;
grant execute on function public.can_see_expense(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Ledger and balances
-- ---------------------------------------------------------------------------

create view public.v_ledger_entries
with (security_invoker = true)
as
select
  e.group_id,
  e.currency,
  e.id as ref_id,
  'expense_payer'::text as kind,
  p.user_id,
  p.amount_minor as delta_minor,
  e.expense_date as occurred_on
from public.expense_payers p
join public.expenses e on e.id = p.expense_id
where e.deleted_at is null

union all

select
  e.group_id,
  e.currency,
  e.id,
  'expense_participant'::text,
  pt.user_id,
  -pt.owed_minor,
  e.expense_date
from public.expense_participants pt
join public.expenses e on e.id = pt.expense_id
where e.deleted_at is null

union all

select
  s.group_id,
  s.currency,
  s.id,
  'settlement_sender'::text,
  s.from_user_id,
  s.amount_minor,
  s.settled_on
from public.settlements s
where s.voided_at is null

union all

select
  s.group_id,
  s.currency,
  s.id,
  'settlement_receiver'::text,
  s.to_user_id,
  -s.amount_minor,
  s.settled_on
from public.settlements s
where s.voided_at is null;

grant select on public.v_ledger_entries to authenticated;

create or replace function public.get_group_balances(p_group uuid)
returns table (user_id uuid, net_minor bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.user_id, sum(l.delta_minor)::bigint
  from public.v_ledger_entries l
  where l.group_id = p_group
  group by l.user_id
  order by l.user_id;
$$;

create or replace function public.get_overall_balances()
returns table (group_id uuid, net_minor bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.group_id, sum(l.delta_minor)::bigint
  from public.v_ledger_entries l
  where l.user_id = (select auth.uid())
  group by l.group_id
  order by l.group_id nulls last;
$$;

revoke all on function public.get_group_balances(uuid) from public;
revoke all on function public.get_overall_balances() from public;
grant execute on function public.get_group_balances(uuid) to authenticated;
grant execute on function public.get_overall_balances() to authenticated;
