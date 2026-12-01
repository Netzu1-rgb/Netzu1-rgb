-- Security checks for a Supabase database (read only). Every row is something to explain or fix.
select 'tabla sin RLS' as hallazgo, c.relname::text as detalle
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'anon tiene permiso directo', table_name || ': ' || string_agg(privilege_type, ',')
  from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' group by table_name
union all
select 'política abierta', tablename || '.' || policyname || ' (' || cmd || ')'
  from pg_policies where schemaname = 'public' and (qual = 'true' or with_check = 'true' or 'anon' = any(roles) or 'public' = any(roles))
union all
select 'security definer sin search_path', n.nspname || '.' || p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where p.prosecdef and n.nspname not in ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime', 'extensions', 'graphql', 'graphql_public', 'pgbouncer', 'vault', 'supabase_functions', 'net', 'cron')
   and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%')
union all
select 'anon puede ejecutar (revisar)', p.proname || case when p.prosecdef then ' [definer]' else '' end
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
union all
select 'vista sin security_invoker', c.relname::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'v'
   and coalesce((select option_value from pg_options_to_table(c.reloptions) where option_name = 'security_invoker'), 'false') <> 'true'
union all
select 'esquema privado accesible', 'private para ' || r
  from (values ('anon'), ('authenticated')) t(r)
 where exists (select 1 from pg_namespace where nspname = 'private') and has_schema_privilege(r, 'private', 'usage')
order by 1, 2;
