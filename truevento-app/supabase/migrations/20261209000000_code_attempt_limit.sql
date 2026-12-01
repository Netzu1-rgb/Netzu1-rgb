-- Codes (student/instructor invitations and the admin code) can no longer be guessed by trying
-- many of them: after too many wrong codes from the same person (or from everyone together in a
-- short time) the checks stop answering for 15 minutes. A wrong admin code is now recorded
-- (returned as an error object instead of raised, so the record is not rolled back), and an
-- account that is already linked no longer spends a use of the code.

create table if not exists private.code_failures (
  id  bigserial primary key,
  at  timestamptz not null default now(),
  who text not null
);
create index if not exists code_failures_at_idx on private.code_failures (at);
create index if not exists code_failures_who_idx on private.code_failures (who, at);
revoke all on private.code_failures from public, anon, authenticated;
revoke all on sequence private.code_failures_id_seq from public, anon, authenticated;

-- who is asking: the account, else the address the request came from
create or replace function private.code_caller() returns text
language sql stable security definer set search_path = public, private as $$
  select coalesce(
    auth.uid()::text,
    nullif(btrim(split_part(coalesce(
      nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip',
      nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), ''),
    'anon')
$$;

-- 30 wrong codes in 15 minutes from one caller, or 300 from everyone, closes the checks for a while
create or replace function private.codes_locked(p_who text) returns boolean
language sql stable security definer set search_path = public, private as $$
  select (select count(*) from private.code_failures where who = p_who and at > now() - interval '15 minutes') >= 30
      or (select count(*) from private.code_failures where at > now() - interval '15 minutes') >= 300
$$;

create or replace function private.code_failed(p_who text) returns void
language sql security definer set search_path = public, private as $$
  delete from private.code_failures where at < now() - interval '1 day';
  insert into private.code_failures (who) values (p_who);
$$;

revoke execute on function private.code_caller(), private.codes_locked(text), private.code_failed(text) from public, anon, authenticated;

-- the code typed on the sign-in screen: what it is, or nothing (wrong ones are counted)
create or replace function public.invite_preview(p_code text) returns json
language plpgsql volatile security definer set search_path = public, private as $$
declare
  who text := private.code_caller();
  res json;
begin
  if private.codes_locked(who) then
    return null;
  end if;
  select coalesce(
    (select json_build_object(
              'kind', inv.kind,
              'first_name', split_part(trim(coalesce(s.full_name, i.full_name)), ' ', 1))
       from public.app_invites inv
       left join public.students s on s.id = inv.student_id
       left join public.instructors i on i.id = inv.instructor_id
      where inv.code = (select case when length(c) = 8 then substr(c, 1, 4) || '-' || substr(c, 5, 4) else c end
                          from (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as c) x)
        and inv.used_at is null and inv.expires_at > now()),
    case when private.valid_admin_code(p_code) then json_build_object('kind', 'admin', 'first_name', null) end)
  into res;
  if res is null then
    perform private.code_failed(who);
  end if;
  return res;
end $$;

-- the admin code: wrong codes are counted; too many close it for 15 minutes
create or replace function public.claim_admin_code(p_code text, p_name text) returns json
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  owner_row public.instructors;
  name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if me is null then
    raise exception 'Tenés que iniciar sesión.' using errcode = '42501';
  end if;
  if length(name) < 3 then
    raise exception 'Escribí tu nombre y apellido.' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where id = me and role is not null) then
    raise exception 'Tu cuenta ya está vinculada.' using errcode = 'P0001';
  end if;
  if private.codes_locked(me::text) then
    return json_build_object('error', 'Demasiados intentos. Espera 15 minutos y prueba de nuevo.');
  end if;
  update private.admin_codes set uses_left = uses_left - 1
   where code_hash = public.admin_code_hash(p_code) and uses_left > 0 and expires_at > now();
  if not found then
    perform private.code_failed(me::text);
    return json_build_object('error', 'El código no es válido o ya se usó. Pedile uno nuevo a la escuela.');
  end if;

  -- an owner (e.g. Victoria Linde) is linked to her instructor record, if it is free
  select * into owner_row from public.instructors i
   where i.kind = 'owner' and public.instructor_key(i.full_name) = public.instructor_key(name)
     and not exists (select 1 from public.profiles p where p.instructor_id = i.id)
   limit 1;

  insert into public.profiles (id, role, instructor_id, full_name, active)
  values (me, 'admin', owner_row.id, coalesce(owner_row.full_name, name), true)
  on conflict (id) do update set role = 'admin', instructor_id = owner_row.id,
                                 full_name = coalesce(owner_row.full_name, name), active = true;
  return json_build_object('role', 'admin');
end $$;

revoke execute on function public.claim_admin_code(text, text) from public, anon;
grant execute on function public.claim_admin_code(text, text) to authenticated;
