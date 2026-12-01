-- Students book a trip (e.g. "Full day en la lagoa") from their app, with optional class hours.
-- A trip request is a lesson of kind 'trip' (hours = the class hours wanted, 0 = only the trip).
-- The school agrees the price on WhatsApp and confirms it in the management app: the student is
-- added to that day's trip (created if needed) with the agreed price, and the class hours asked
-- for are kept on the participant (instructor and rates) until the class is registered.

alter table public.lessons add column if not exists kind text not null default 'class' check (kind in ('class', 'trip'));
alter table public.lessons drop constraint if exists lessons_hours_check;
alter table public.lessons add constraint lessons_hours_check
  check (hours >= 0 and hours <= 8 and hours * 4 = trunc(hours * 4) and (hours > 0 or kind = 'trip'));

alter table public.trip_participants
  add column if not exists lesson_id           uuid references public.lessons (id) on delete set null,
  add column if not exists class_hours         numeric(4, 2) not null default 0 check (class_hours >= 0 and class_hours <= 8),
  add column if not exists class_instructor_id uuid references public.instructors (id) on delete set null,
  add column if not exists class_rate          numeric(14, 2) check (class_rate is null or (class_rate >= 0 and class_rate < 1000000)),
  add column if not exists class_pay           numeric(14, 2) check (class_pay is null or (class_pay >= 0 and class_pay < 1000000)),
  add column if not exists class_id            uuid references public.classes (id) on delete set null;

-- the student asks for a trip (same rules as a class request)
create or replace function public.request_trip(p_date date, p_class_hours numeric default 0, p_note text default null,
  p_lang text default null, p_accept_rules boolean default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  sid uuid := public.my_student_id();
  new_id uuid;
begin
  if coalesce(p_class_hours, 0) <> 0 then
    perform public.check_lesson_hours(p_class_hours);
  end if;
  if p_accept_rules is not true then
    raise exception 'Tenés que aceptar las normas de la escuela para reservar.' using errcode = '22023';
  end if;
  if sid is null then
    raise exception 'Solo los alumnos pueden pedir clases desde acá.' using errcode = '42501';
  end if;
  if p_date < (now() at time zone 'America/Fortaleza')::date then
    raise exception 'Elegí una fecha de hoy en adelante.' using errcode = '22023';
  end if;
  if p_date > (now() at time zone 'America/Fortaleza')::date + 180 then
    raise exception 'Elegí una fecha dentro de los próximos 6 meses.' using errcode = '22023';
  end if;
  if (select count(*) from public.lessons where student_id = sid and status = 'requested') >= 10 then
    raise exception 'Ya tenés muchas solicitudes pendientes. Esperá a que la escuela responda.' using errcode = 'P0001';
  end if;
  insert into public.lessons (student_id, lesson_date, start_time, hours, status, student_note, class_lang, rules_accepted_at, kind)
  values (sid, p_date, null, coalesce(p_class_hours, 0), 'requested', nullif(trim(p_note), ''),
          coalesce(public.valid_class_lang(p_lang), (select lang from public.students where id = sid), 'es'), now(), 'trip')
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.request_trip(date, numeric, text, text, boolean) from public, anon;
grant execute on function public.request_trip(date, numeric, text, text, boolean) to authenticated;

-- the school confirms it: agreed price, meeting time, and (with class hours) who teaches and the rates
create or replace function public.confirm_trip_request(p_lesson uuid, p_price numeric, p_time time,
  p_instructor uuid default null, p_rate numeric default null, p_pay numeric default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  l public.lessons;
  ins public.instructors;
  trip_uuid uuid;
  pay numeric;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede confirmar trips.' using errcode = '42501';
  end if;
  select * into l from public.lessons where id = p_lesson for update;
  if not found or l.kind <> 'trip' then
    raise exception 'Pedido de trip inexistente.' using errcode = 'P0001';
  end if;
  if l.status not in ('requested', 'confirmed') then
    raise exception 'Este pedido ya no se puede cambiar.' using errcode = 'P0001';
  end if;
  if p_price is null or p_price < 0 or p_price >= 1000000 or p_price * 100 <> trunc(p_price * 100) then
    raise exception 'Escribí el precio del trip acordado con el alumno.' using errcode = '22023';
  end if;
  if p_time is null then
    raise exception 'Elegí el horario de salida del trip.' using errcode = '22023';
  end if;
  if l.hours > 0 then
    select * into ins from public.instructors where id = p_instructor and active;
    if not found then
      raise exception 'Elegí quién da las horas de clase del trip.' using errcode = '22023';
    end if;
    if p_rate is null or p_rate < 0 or p_rate >= 1000000 then
      raise exception 'Escribí el precio por hora de la clase.' using errcode = '22023';
    end if;
    pay := case when ins.kind = 'owner' then 0 else coalesce(p_pay, ins.hourly_pay) end;
  end if;

  -- that day's trip (one per day unless the school made more); created if there is none
  select id into trip_uuid from public.trips
   where trip_date = l.lesson_date and status <> 'cancelled' order by created_at limit 1;
  if trip_uuid is null then
    insert into public.trips (trip_date) values (l.lesson_date) returning id into trip_uuid;
  end if;

  insert into public.trip_participants (trip_id, student_id, price, lesson_id, class_hours, class_instructor_id, class_rate, class_pay)
  values (trip_uuid, l.student_id, p_price, l.id, l.hours, case when l.hours > 0 then p_instructor end,
          case when l.hours > 0 then p_rate end, case when l.hours > 0 then pay end)
  on conflict (trip_id, student_id) do update
    set price = excluded.price, lesson_id = excluded.lesson_id, class_hours = excluded.class_hours,
        class_instructor_id = excluded.class_instructor_id, class_rate = excluded.class_rate, class_pay = excluded.class_pay;

  update public.lessons
     set status = 'confirmed', start_time = p_time, instructor_id = case when l.hours > 0 then p_instructor end
   where id = l.id;
  return trip_uuid;
end $$;
revoke execute on function public.confirm_trip_request(uuid, numeric, time, uuid, numeric, numeric) from public, anon;
grant execute on function public.confirm_trip_request(uuid, numeric, time, uuid, numeric, numeric) to authenticated;

-- a cancelled trip request leaves the trip (unless its class was already registered)
create or replace function private.trip_request_cancelled() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.trip_participants where lesson_id = new.id and class_id is null;
  return null;
end $$;
drop trigger if exists lessons_trip_cancelled on public.lessons;
create trigger lessons_trip_cancelled after update of status on public.lessons
  for each row when (new.kind = 'trip' and new.status = 'cancelled' and old.status <> 'cancelled')
  execute function private.trip_request_cancelled();

-- trips are confirmed and closed only through the functions above (not as a class)
do $$
declare
  def text;
begin
  foreach def in array array['public.confirm_lesson(uuid, uuid, date, time, numeric, text)', 'public.complete_lesson(uuid, numeric, text, uuid[], uuid[])'] loop
    def := pg_get_functiondef(def::regprocedure);
    if position('l.kind = ''trip''' in def) = 0 then
      def := regexp_replace(def,
        '(select \* into l from public\.lessons where id = p_lesson for update;\s*if not found then\s*raise exception ''Clase inexistente\.'' using errcode = ''P0001'';\s*end if;)',
        E'\\1\n  if l.kind = ''trip'' then\n    raise exception ''Los trips se confirman en la gestión (Solicitudes).'' using errcode = ''P0001'';\n  end if;');
      if position('l.kind = ''trip''' in def) = 0 then
        raise exception 'could not add the trip check';
      end if;
      execute def;
    end if;
  end loop;
end $$;

-- the agenda also says which ones are trips
drop function if exists public.agenda(date, date);
create function public.agenda(p_from date, p_to date)
returns table(id uuid, student_id uuid, student_name text, instructor_id uuid, instructor_name text, lesson_date date,
  start_time time, hours numeric, status text, student_note text, staff_note text, created_at timestamptz,
  price_pending boolean, class_lang text, student_phone text, student_lang text, kind text)
language sql stable security definer set search_path = public as $$
  select l.id, l.student_id, s.full_name, l.instructor_id, i.full_name,
         l.lesson_date, l.start_time, l.hours, l.status, l.student_note, l.staff_note, l.created_at,
         (select public.has_access()) and s.hourly_rate is null and l.kind = 'class', l.class_lang,
         case when (select public.has_access()) then s.phone end,
         case when (select public.has_access()) then s.lang end,
         l.kind
    from public.lessons l
    join public.students s on s.id = l.student_id
    left join public.instructors i on i.id = l.instructor_id
   where l.lesson_date between p_from and p_to
     and ((select public.has_access()) or l.student_id = (select public.my_student_id()))
   order by l.lesson_date, l.start_time
$$;
revoke execute on function public.agenda(date, date) from public, anon;
grant execute on function public.agenda(date, date) to authenticated;

-- notifications: a trip says "trip", not "class"
do $$
declare
  def text := pg_get_functiondef('public.lessons_notify'::regproc);
  pairs text[][] := array[
    [$a$'title', 'Nueva solicitud de clase'$a$, $a$'title', case when new.kind = 'trip' then 'Nuevo pedido de trip' else 'Nueva solicitud de clase' end$a$],
    [$a$'title', 'Nova solicitação de aula'$a$, $a$'title', case when new.kind = 'trip' then 'Novo pedido de trip' else 'Nova solicitação de aula' end$a$],
    [$a$'title', 'New lesson request'$a$, $a$'title', case when new.kind = 'trip' then 'New trip request' else 'New lesson request' end$a$],
    [$a$'title', '¡Clase confirmada!'$a$, $a$'title', case when new.kind = 'trip' then '¡Trip confirmado!' else '¡Clase confirmada!' end$a$],
    [$a$'title', 'Aula confirmada!'$a$, $a$'title', case when new.kind = 'trip' then 'Trip confirmado!' else 'Aula confirmada!' end$a$],
    [$a$'title', 'Lesson confirmed!'$a$, $a$'title', case when new.kind = 'trip' then 'Trip confirmed!' else 'Lesson confirmed!' end$a$],
    [$a$'title', 'No pudimos confirmar tu clase'$a$, $a$'title', case when new.kind = 'trip' then 'No pudimos confirmar tu trip' else 'No pudimos confirmar tu clase' end$a$],
    [$a$'title', 'Clase cancelada'$a$, $a$'title', case when new.kind = 'trip' then 'Trip cancelado' else 'Clase cancelada' end$a$]
  ];
  i int;
begin
  if position('new.kind' in def) > 0 then return; end if;
  for i in 1 .. array_length(pairs, 1) loop
    if position(pairs[i][1] in def) = 0 then
      raise exception 'lessons_notify: text not found: %', pairs[i][1];
    end if;
    def := replace(def, pairs[i][1], pairs[i][2]);
  end loop;
  execute def;
end $$;

-- the school's notice for a trip request: "pidió un trip el 20/12 + 1:30 h de clase"
do $$
declare
  def text := pg_get_functiondef('public.lessons_notify'::regproc);
  a text := $a$' pidió el ' || day || ' · ' || dur$a$;
begin
  if position('''un trip el ''' in def) > 0 then return; end if;
  if position(a in def) = 0 then raise exception 'lessons_notify: request text not found'; end if;
  def := replace(def, a, $b$' pidió ' || case when new.kind = 'trip' then 'un trip el ' || day || case when new.hours > 0 then ' + ' || dur || ' de clase' else '' end else 'el ' || day || ' · ' || dur end$b$);
  execute def;
end $$;
