-- Tests for trips (only admins; classes of a trip are normal classes). Rolled back at the end.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create schema tests;
create function tests.act_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lucas@test.local');
select tests.act_as('00000000-0000-0000-0000-0000000000d1');
select public.setup_school('TRUEVENTO', 'Victoria Linde', 'Socio Dos', 'BRL', 1::smallint);
reset role;
insert into public.instructors (id, full_name, kind, hourly_pay) values ('00000000-0000-0000-0000-0000000000e1', 'Lucas Externo', 'external', 50);
update public.profiles set role = 'instructor', instructor_id = '00000000-0000-0000-0000-0000000000e1', active = true where id = '00000000-0000-0000-0000-0000000000d2';
insert into public.profiles (id, role, instructor_id, active) select '00000000-0000-0000-0000-0000000000d2', 'instructor', '00000000-0000-0000-0000-0000000000e1', true
  where not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d2');
insert into public.students (id, full_name) values ('00000000-0000-0000-0000-0000000000f1', 'Ana Trip'), ('00000000-0000-0000-0000-0000000000f2', 'Beto Trip');

\echo '1. the admin creates a trip with participants, expenses and a class'
select tests.act_as('00000000-0000-0000-0000-0000000000d1');
insert into public.trips (id, trip_date) values ('00000000-0000-0000-0000-00000000aa01', '2026-12-10');
insert into public.trip_participants (trip_id, student_id, price) values
  ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000f1', 300),
  ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000f2', 250);
insert into public.trip_expenses (trip_id, kind, name, amount) values
  ('00000000-0000-0000-0000-00000000aa01', 'driver', 'João', 200),
  ('00000000-0000-0000-0000-00000000aa01', 'food', 'Barraca do Zé', 120);
insert into public.classes (student_id, instructor_id, class_date, hours, student_rate, instructor_rate, trip_id)
values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', '2026-12-10', 2, 150, 50, '00000000-0000-0000-0000-00000000aa01');
do $$ begin
  assert (select title from public.trips where id = '00000000-0000-0000-0000-00000000aa01') = 'Full day en la lagoa';
  assert (select sum(price) from public.trip_participants) = 550;
  assert (select sum(amount) from public.trip_expenses) = 320;
  assert (select instructor_pay from public.classes where trip_id is not null) = 100, 'a trip class pays the instructor as usual';
end $$;
reset role;

\echo '2. an instructor sees no trips, participants or expenses (the school''s costs), and cannot add them'
select tests.act_as('00000000-0000-0000-0000-0000000000d2');
do $$ begin
  assert (select count(*) from public.trips) = 0;
  assert (select count(*) from public.trip_participants) = 0;
  assert (select count(*) from public.trip_expenses) = 0;
  begin
    insert into public.trip_expenses (trip_id, kind, name, amount) values ('00000000-0000-0000-0000-00000000aa01', 'other', 'x', 1);
    raise exception 'instructor inserted an expense';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.classes where trip_id is not null) = 1, 'but sees the class they gave';
end $$;
reset role;

\echo '3. anonymous: nothing'
set role anon;
do $$ begin
  begin perform count(*) from public.trips; raise exception 'anon read trips'; exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo '4. invalid amounts and kinds are refused; deleting a trip keeps its classes'
do $$ begin
  begin insert into public.trip_expenses (trip_id, kind, name, amount) values ('00000000-0000-0000-0000-00000000aa01', 'driver', 'X', -1); raise exception 'negative'; exception when check_violation then null; end;
  begin insert into public.trip_expenses (trip_id, kind, name, amount) values ('00000000-0000-0000-0000-00000000aa01', 'boat', 'X', 1); raise exception 'kind'; exception when check_violation then null; end;
end $$;
select tests.act_as('00000000-0000-0000-0000-0000000000d1');
delete from public.trips where id = '00000000-0000-0000-0000-00000000aa01';
do $$ begin
  assert (select count(*) from public.classes where student_id = '00000000-0000-0000-0000-0000000000f1') = 1, 'the class (money already counted) stays';
  assert (select count(*) from public.trip_expenses) = 0;
end $$;
reset role;

rollback;
\echo 'OK: trips'
