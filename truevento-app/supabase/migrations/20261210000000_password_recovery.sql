-- Password recovery without email: the school gives the student a one-time code.
-- Accounts are usernames (no real inbox), so the usual "reset by email" cannot work. Instead an
-- admin creates a code for a student (valid 2 hours, single use, stored only as a hash), sends it
-- by WhatsApp, and the student sets a new password with it. Wrong codes count towards the same
-- attempt limit as invitations. Every open session of that account is closed afterwards.
-- New passwords must have 8+ characters, an uppercase and a lowercase letter, a number and a symbol.

create table if not exists private.password_resets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  code_hash  text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index if not exists password_resets_user_idx on private.password_resets (user_id);
revoke all on private.password_resets from public, anon, authenticated;

-- the password rules (the apps show the same list)
create or replace function public.password_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(length(p) >= 8 and length(p) <= 72 and p ~ '[A-Z]' and p ~ '[a-z]' and p ~ '[0-9]' and p ~ '[^A-Za-z0-9]', false)
$$;

create or replace function private.reset_code_hash(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;
revoke execute on function private.reset_code_hash(text) from public, anon, authenticated;

-- an admin creates a code for a student; the code is shown once and never stored in clear
create or replace function public.create_password_reset(p_student uuid) returns json
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare
  target public.profiles;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  raw bytea := extensions.gen_random_bytes(8);
  code text := '';
  until timestamptz := now() + interval '2 hours';
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede crear códigos de recuperación.' using errcode = '42501';
  end if;
  select * into target from public.profiles where student_id = p_student limit 1;
  if target.id is null or target.username is null then
    raise exception 'Este alumno todavía no tiene cuenta en la app.' using errcode = 'P0001';
  end if;
  for i in 0..7 loop
    code := code || substr(alphabet, 1 + (get_byte(raw, i) % length(alphabet)), 1);
  end loop;
  -- only the newest code works
  delete from private.password_resets where user_id = target.id and used_at is null;
  insert into private.password_resets (user_id, code_hash, created_by, expires_at)
  values (target.id, private.reset_code_hash(code), auth.uid(), until);
  -- with the student's WhatsApp and language, so the school can send it in one tap
  return (select json_build_object('code', substr(code, 1, 4) || '-' || substr(code, 5, 4), 'username', target.username,
                                   'expires_at', until, 'name', st.full_name, 'phone', st.phone, 'lang', st.lang)
            from public.students st where st.id = p_student);
end $$;
revoke execute on function public.create_password_reset(uuid) from public, anon;
grant execute on function public.create_password_reset(uuid) to authenticated;

-- the student sets a new password with the code (no session needed)
create or replace function public.reset_password_with_code(p_username text, p_code text, p_password text) returns json
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare
  who text := private.code_caller();
  target uuid;
  reset_id uuid;
begin
  if private.codes_locked(who) then
    return json_build_object('error', 'Demasiados intentos. Espera 15 minutos y prueba de nuevo.');
  end if;
  if not public.password_ok(p_password) then
    return json_build_object('error', 'La contraseña no cumple los requisitos.');
  end if;
  select p.id into target from public.profiles p
   where p.username = lower(btrim(coalesce(p_username, ''))) limit 1;
  select r.id into reset_id from private.password_resets r
   where r.user_id = target and r.code_hash = private.reset_code_hash(p_code)
     and r.used_at is null and r.expires_at > now()
   limit 1;
  if reset_id is null then
    perform private.code_failed(who);
    return json_build_object('error', 'El usuario o el código no son válidos, o el código venció. Pide uno nuevo a la escuela.');
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
   where id = target;
  update private.password_resets set used_at = now() where id = reset_id;
  -- whoever was signed in with the old password, anywhere, is signed out
  delete from auth.sessions where user_id = target;
  return json_build_object('ok', true);
end $$;
revoke execute on function public.reset_password_with_code(text, text, text) from public;
grant execute on function public.reset_password_with_code(text, text, text) to anon, authenticated;
