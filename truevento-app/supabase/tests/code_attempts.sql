-- Tests for the limit on wrong codes (invitations and the admin code). Rolled back at the end.
\set ON_ERROR_STOP on
\set QUIET on
begin;
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'intruso@test.local');
insert into private.admin_codes (code_hash, uses_left, expires_at) values (public.admin_code_hash('BUENO123'), 1, now() + interval '30 days');
delete from private.code_failures;

\echo '1. without signing in: wrong codes are counted, and after 30 the right one is not revealed either'
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.7, 10.0.0.1"}', true);
set role anon;
do $$ begin
  assert public.invite_preview('BUENO123') ->> 'kind' = 'admin';
  for i in 1..30 loop perform public.invite_preview('MALO' || i); end loop;
  assert public.invite_preview('BUENO123') is null, 'locked after 30 wrong codes';
end $$;
reset role;
do $$ begin assert (select count(*) from private.code_failures where who = '203.0.113.7') = 30; end $$;

\echo '2. another address is not affected'
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.9"}', true);
set role anon;
do $$ begin assert public.invite_preview('BUENO123') ->> 'kind' = 'admin'; end $$;
reset role;

\echo '3. signed in: wrong admin codes are recorded (not lost with an error) and then it closes'
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
set role authenticated;
do $$ begin
  for i in 1..30 loop
    assert public.claim_admin_code('MALO' || i, 'Intruso Prueba') ->> 'error' like 'El código no es válido%';
  end loop;
  assert public.claim_admin_code('BUENO123', 'Intruso Prueba') ->> 'error' like 'Demasiados intentos%', 'locked even with the right code';
end $$;
reset role;
do $$ begin
  assert (select uses_left from private.admin_codes where code_hash = public.admin_code_hash('BUENO123')) = 1, 'the code was not spent';
  assert not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c1' and role = 'admin');
end $$;

\echo '4. the attempts table stays private'
set role authenticated;
do $$ begin
  begin perform count(*) from private.code_failures; raise exception 'readable'; exception when insufficient_privilege then null; end;
end $$;
reset role;

rollback;
\echo 'OK: code_attempts'
