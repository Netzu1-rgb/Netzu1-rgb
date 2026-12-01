-- Trips (e.g. "Full day en la lagoa"): a day out with several students.
--   trips               the day: date, name, state
--   trip_participants   each student and what they paid for the trip (agreed price, in the school's currency)
--   trip_expenses       what the school paid: the driver, the food, anything else; by name, so each
--                       driver or place keeps a history of what they were paid
--   classes.trip_id     classes given during the trip are normal classes (hours, instructor pay,
--                       settlements) marked with their trip
-- Only admins see and change trips (they hold the school's costs).

create table if not exists public.trips (
  id         uuid primary key default gen_random_uuid(),
  trip_date  date not null,
  title      text not null default 'Full day en la lagoa' check (length(btrim(title)) between 1 and 120),
  status     text not null default 'planned' check (status in ('planned', 'done', 'cancelled')),
  notes      text check (notes is null or length(notes) <= 2000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trips_date_idx on public.trips (trip_date);

create table if not exists public.trip_participants (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete restrict,
  price      numeric(14, 2) not null default 0 check (price >= 0 and price < 1000000),
  created_at timestamptz not null default now(),
  unique (trip_id, student_id)
);
create index if not exists trip_participants_student_idx on public.trip_participants (student_id);

create table if not exists public.trip_expenses (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  kind       text not null check (kind in ('driver', 'food', 'other')),
  name       text not null check (length(btrim(name)) between 1 and 120),
  amount     numeric(14, 2) not null check (amount >= 0 and amount < 1000000),
  created_at timestamptz not null default now()
);
create index if not exists trip_expenses_trip_idx on public.trip_expenses (trip_id);
create index if not exists trip_expenses_name_idx on public.trip_expenses (kind, lower(name));

alter table public.classes add column if not exists trip_id uuid references public.trips (id) on delete set null;
create index if not exists classes_trip_idx on public.classes (trip_id) where trip_id is not null;

drop trigger if exists trips_touch on public.trips;
create trigger trips_touch before update on public.trips for each row execute function public.touch_updated_at();

alter table public.trips enable row level security;
alter table public.trip_participants enable row level security;
alter table public.trip_expenses enable row level security;

drop policy if exists trips_admin on public.trips;
create policy trips_admin on public.trips for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists trip_participants_admin on public.trip_participants;
create policy trip_participants_admin on public.trip_participants for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists trip_expenses_admin on public.trip_expenses;
create policy trip_expenses_admin on public.trip_expenses for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.trips, public.trip_participants, public.trip_expenses from anon;
grant select, insert, update, delete on public.trips, public.trip_participants, public.trip_expenses to authenticated;
