-- DairyFlow schema — Supabase/PostgreSQL
-- Run in the Supabase SQL editor or via `supabase db push`.

create extension if not exists "pgcrypto";

-- Roles ---------------------------------------------------------------------
create type user_role as enum ('owner', 'customer', 'staff');
create type subscription_status as enum ('active', 'paused');
create type delivery_status as enum ('pending', 'delivered', 'missed', 'paused');
create type pause_status as enum ('scheduled', 'active', 'completed', 'cancelled');
create type invoice_status as enum ('generated', 'paid');

-- profiles ------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role user_role not null default 'customer',
  created_at timestamptz not null default now()
);

-- settings (singleton row) --------------------------------------------------
create table settings (
  id smallint primary key default 1 check (id = 1),
  milk_price_per_litre numeric(10,2) not null default 56 check (milk_price_per_litre >= 0),
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;

-- households ----------------------------------------------------------------
create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  user_id uuid references profiles(id) on delete set null,
  address text not null default '',
  daily_quantity numeric(6,2) not null check (daily_quantity > 0),
  subscription_status subscription_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index households_user_idx on households(user_id);
create index households_status_idx on households(subscription_status);

-- pause_requests --------------------------------------------------------------
create table pause_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  status pause_status not null default 'scheduled',
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date <= end_date)
);
create index pause_household_idx on pause_requests(household_id);
create index pause_dates_idx on pause_requests(start_date, end_date);

-- deliveries -------------------------------------------------------------------
create table deliveries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  delivery_date date not null,
  scheduled_quantity numeric(6,2) not null check (scheduled_quantity >= 0),
  delivered_quantity numeric(6,2) not null default 0 check (delivered_quantity >= 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  status delivery_status not null default 'pending',
  delivered_at timestamptz,
  marked_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, delivery_date)          -- prevents duplicate delivery rows
);
create index deliveries_date_idx on deliveries(delivery_date);
create index deliveries_household_idx on deliveries(household_id);
create index deliveries_status_idx on deliveries(status);

-- invoices ---------------------------------------------------------------------
create table invoices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  billing_month char(7) not null,               -- 'YYYY-MM'
  total_delivered_litres numeric(10,3) not null default 0,
  chargeable_days integer not null default 0,
  paused_days integer not null default 0,
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  status invoice_status not null default 'generated',
  generated_at timestamptz not null default now(),
  unique (household_id, billing_month)           -- one invoice per household per month
);
create index invoices_month_idx on invoices(billing_month);

-- audit_logs --------------------------------------------------------------------
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  created_at timestamptz not null default now()
);
create index audit_created_idx on audit_logs(created_at desc);

-- updated_at trigger -------------------------------------------------------------
create or replace function touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger households_touch before update on households
  for each row execute function touch_updated_at();
create trigger pause_touch before update on pause_requests
  for each row execute function touch_updated_at();
create trigger settings_touch before update on settings
  for each row execute function touch_updated_at();

-- Row-Level Security --------------------------------------------------------------
alter table profiles enable row level security;
alter table households enable row level security;
alter table pause_requests enable row level security;
alter table deliveries enable row level security;
alter table invoices enable row level security;
alter table settings enable row level security;
alter table audit_logs enable row level security;

-- Helper: current user's role
create or replace function my_role() returns user_role as $$
  select role from profiles where id = auth.uid();
$$ language sql stable security definer;

-- profiles: users read/update own row; owner reads all
create policy profiles_select_own on profiles for select
  using (id = auth.uid() or my_role() = 'owner');
create policy profiles_update_own on profiles for update
  using (id = auth.uid());

-- households: owner full access; customer reads own; staff reads all
create policy households_owner on households for all
  using (my_role() = 'owner') with check (my_role() = 'owner');
create policy households_customer_read on households for select
  using (user_id = auth.uid());
create policy households_staff_read on households for select
  using (my_role() = 'staff');
create policy households_customer_insert on households for insert
  with check (user_id = auth.uid());

-- pause_requests: owner all; customer manages own household's; staff read
create policy pauses_owner on pause_requests for all
  using (my_role() = 'owner') with check (my_role() = 'owner');
create policy pauses_customer on pause_requests for all
  using (exists (select 1 from households h where h.id = household_id and h.user_id = auth.uid()))
  with check (exists (select 1 from households h where h.id = household_id and h.user_id = auth.uid()));
create policy pauses_staff_read on pause_requests for select
  using (my_role() = 'staff');

-- deliveries: owner all; staff read+update; customer reads own household's
create policy deliveries_owner on deliveries for all
  using (my_role() = 'owner') with check (my_role() = 'owner');
create policy deliveries_staff on deliveries for select, update
  using (my_role() = 'staff');
create policy deliveries_customer_read on deliveries for select
  using (exists (select 1 from households h where h.id = household_id and h.user_id = auth.uid()));

-- invoices: owner all; customer reads own household's
create policy invoices_owner on invoices for all
  using (my_role() = 'owner') with check (my_role() = 'owner');
create policy invoices_customer_read on invoices for select
  using (exists (select 1 from households h where h.id = household_id and h.user_id = auth.uid()));

-- settings: everyone authenticated can read; owner updates
create policy settings_read on settings for select using (auth.role() = 'authenticated');
create policy settings_owner on settings for update using (my_role() = 'owner');

-- audit_logs: owner reads all; authenticated users insert own
create policy audit_owner_read on audit_logs for select using (my_role() = 'owner');
create policy audit_insert on audit_logs for insert with check (actor_id = auth.uid());
