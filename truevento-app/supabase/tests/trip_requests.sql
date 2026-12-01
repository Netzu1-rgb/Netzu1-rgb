-- Tests for trip requests from the students app. Rolled back at the end.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create schema tests;
create function tests.act_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function tests.fails(stmt text) returns text language plpgsql as $$
begin
  execute stmt;
  raise exception 'EXPECTED FAILURE, but it succeeded: %', stmt;
exception when others then
  if sqlerrm like 'EXPECTED FAILURE%' then raise; end if;
  return sqlerrm;
end $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@t.local'),
  ('00000000-0000-0000-0000-0000000001a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lucas@t.local'),
  ('00000000-0000-0000-0000-0000000001a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@t.local'),
  ('00000000-0000-0000-0000-0000000001a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'beto@t.local');
select tests.act_as('00000000-0000-0000-0000-0000000001a1');
select public.setup_school('TRUEVENTO', 'Victoria Linde', 'Socio Dos', 'BRL', 1::smallint);
reset role;
insert into public.instructors (id, full_name, kind, hourly_pay) values ('00000000-0000-0000-0000-0000000001e1', 'Lucas', 'external', 50);
insert into public.profiles (id, role, instructor_id, active) values ('00000000-0000-0000-0000-0000000001a2', 'instructor', '00000000-0000-0000-0000-0000000001e1', true)
  on conflict (id) do update set role = 'instructor', instructor_id = excluded.instructor_id, active = true;
insert into public.students (id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000001f1', 'Ana', '+55 88 99999-1111'), ('00000000-0000-0000-0000-0000000001f2', 'Beto', '+55 88 99999-2222');
insert into public.profiles (id, role, student_id, active) values
  ('00000000-0000-0000-0000-0000000001a3', 'student', '00000000-0000-0000-0000-0000000001f1', true),
  ('00000000-0000-0000-0000-0000000001a4', 'student', '00000000-0000-0000-0000-0000000001f2', true)
  on conflict (id) do update set role = 'student', student_id = excluded.student_id, active = true;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

\echo '1. students ask for the trip: Ana with 1:30 h of class, Beto only the trip'
select tests.act_as('00000000-0000-0000-0000-0000000001a3');
insert into ids select 'ana', public.request_trip(current_date + 3, 1.5, 'Primera vez', 'es', true);
select tests.fails($$select public.request_trip(current_date + 3, 1.5, null, 'es', false)$$) as "rules required";
select tests.fails($$select public.request_trip(current_date + 3, 1.2, null, 'es', true)$$) as "quarter hours";
reset role;
select tests.act_as('00000000-0000-0000-0000-0000000001a4');
insert into ids select 'beto', public.request_trip(current_date + 3, 0, null, 'es', true);
do $$ begin
  assert (select kind from public.agenda(current_date, current_date + 10) where id = (select id from ids where name = 'beto')) = 'trip';
  assert (select count(*) from public.agenda(current_date, current_date + 10)) = 1, 'a student sees only their own';
end $$;
reset role;

\echo '2. an instructor cannot confirm a trip as a class; only an admin confirms trips'
select tests.act_as('00000000-0000-0000-0000-0000000001a2');
select tests.fails(format($$select public.confirm_lesson(%L, '00000000-0000-0000-0000-0000000001e1', current_date + 3, '09:00', 1.5)$$, (select id from ids where name = 'ana'))) as "not as a class";
select tests.fails(format($$select public.confirm_trip_request(%L, 300, '09:00')$$, (select id from ids where name = 'beto'))) as "instructor cannot confirm trips";
reset role;

\echo '3. the admin confirms: both students end up in the same trip, with their prices and Ana''s class'
select tests.act_as('00000000-0000-0000-0000-0000000001a1');
select tests.fails(format($$select public.confirm_trip_request(%L, 300, '09:00')$$, (select id from ids where name = 'ana'))) as "class hours need an instructor";
insert into ids select 'trip', public.confirm_trip_request((select id from ids where name = 'ana'), 300, '09:00', '00000000-0000-0000-0000-0000000001e1', 150, null);
select public.confirm_trip_request((select id from ids where name = 'beto'), 250, '09:00');
do $$ begin
  assert (select count(*) from public.trips) = 1, 'one trip for that day';
  assert (select sum(price) from public.trip_participants) = 550;
  assert (select class_hours from public.trip_participants where student_id = '00000000-0000-0000-0000-0000000001f1') = 1.5;
  assert (select class_pay from public.trip_participants where student_id = '00000000-0000-0000-0000-0000000001f1') = 50, 'the instructor''s usual pay';
  assert (select class_instructor_id from public.trip_participants where student_id = '00000000-0000-0000-0000-0000000001f2') is null;
  assert (select status from public.lessons where id = (select id from ids where name = 'ana')) = 'confirmed';
  assert (select start_time from public.lessons where id = (select id from ids where name = 'beto')) = '09:00';
end $$;
reset role;

\echo '4. a cancelled trip request leaves the trip'
select tests.act_as('00000000-0000-0000-0000-0000000001a4');
select public.cancel_lesson((select id from ids where name = 'beto'), null);
reset role;
do $$ begin
  assert (select count(*) from public.trip_participants) = 1;
  assert not exists (select 1 from public.trip_participants where student_id = '00000000-0000-0000-0000-0000000001f2');
end $$;

\echo '5. classes still need more than 0 hours'
do $$ begin
  begin
    insert into public.lessons (student_id, lesson_date, hours, status, kind) values ('00000000-0000-0000-0000-0000000001f1', current_date + 5, 0, 'requested', 'class');
    raise exception 'a class with 0 hours was accepted';
  exception when check_violation then null;
  end;
end $$;

rollback;
\echo 'OK: trip_requests'
