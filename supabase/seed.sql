-- DairyFlow seed data — 8 fictional households (sprint brief) + Dec 2026 deliveries.
-- Run AFTER 0001_init.sql. Safe to re-run (idempotent via fixed UUIDs / ON CONFLICT).

do $$
declare
  v_owner uuid;
  v_price numeric := 56;
begin
  -- Demo owner profile (linked to a Supabase auth user you create separately)
  select id into v_owner from profiles where role = 'owner' limit 1;

  -- If no owner profile exists yet, create placeholder profiles for demo users.
  -- In production these link to real auth.users via Supabase Auth signup.
  insert into profiles (id, full_name, role)
  select gen_random_uuid(), 'Demo Owner', 'owner'
  where not exists (select 1 from profiles where role = 'owner')
  returning id into v_owner;

  -- Households (Khan=4th, Reddy=8th per brief ordering)
  insert into households (name, address, daily_quantity) values
    ('Sharma',  '12, 5th Main, Vijayanagar',        1),
    ('Rao',     '48, 3rd Cross, Nazarbad',          0.5),
    ('Iyer',    '7, Gandhi Nagar',                  2),
    ('Khan',    '23, Sultanpet Main Road',          1),
    ('Gowda',   '5, Lakshmi Vilas Road',            1.5),
    ('Thomas',  '31, Jayanagar 4th Block',          0.5),
    ('Bhat',    '9, Railway Colony',                1),
    ('Reddy',   '17, Hosur Road',                   2)
  on conflict do nothing;

  -- Pause requests: Khan Dec 5-9, Reddy Dec 20-22 (2026)
  insert into pause_requests (household_id, start_date, end_date, reason)
  select h.id, '2026-12-05', '2026-12-09', 'Family function — travelling'
  from households h where h.name = 'Khan'
    and not exists (select 1 from pause_requests p where p.household_id = h.id and p.start_date = '2026-12-05');

  insert into pause_requests (household_id, start_date, end_date, reason)
  select h.id, '2026-12-20', '2026-12-22', 'Out of station'
  from households h where h.name = 'Reddy'
    and not exists (select 1 from pause_requests p where p.household_id = h.id and p.start_date = '2026-12-20');

  -- Deliveries for Dec 2026: paused days inside pause windows; past days
  -- delivered except two deterministic misses; future days pending.
  insert into deliveries (household_id, delivery_date, scheduled_quantity, delivered_quantity, unit_price, status, delivered_at)
  select
    h.id,
    d::date,
    h.daily_quantity,
    case
      when p.id is not null then 0
      when d::date <= least(current_date, date '2026-12-31')
           and d::date in (date '2026-12-03', date '2026-12-11')
           and h.name in ('Rao', 'Thomas') then 0
      when d::date <= least(current_date, date '2026-12-31') then h.daily_quantity
      else 0
    end,
    v_price,
    case
      when p.id is not null then 'paused'::delivery_status
      when d::date <= least(current_date, date '2026-12-31')
           and d::date in (date '2026-12-03', date '2026-12-11')
           and h.name in ('Rao', 'Thomas') then 'missed'::delivery_status
      when d::date <= least(current_date, date '2026-12-31') then 'delivered'::delivery_status
      else 'pending'::delivery_status
    end,
    case
      when p.id is null
           and d::date <= least(current_date, date '2026-12-31')
           and not (d::date in (date '2026-12-03', date '2026-12-11') and h.name in ('Rao','Thomas'))
      then now() else null
    end
  from households h
  cross join generate_series(date '2026-12-01', date '2026-12-31', interval '1 day') d
  left join pause_requests p
    on p.household_id = h.id
   and d::date between p.start_date and p.end_date
   and p.status in ('scheduled', 'active')
  where not exists (
    select 1 from deliveries ex
    where ex.household_id = h.id and ex.delivery_date = d::date
  );
end $$;
