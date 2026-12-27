-- Executed in the same transaction as the private schema, never on app startup.
-- Fail if this login exists. Never change privileges on existing WAG objects.
do $$
begin
  execute format('create role vms_mvp_runtime login noinherit nocreatedb nocreaterole
    nobypassrls password %L', current_setting('vms_mvp.new_password'));
end $$;
alter role vms_mvp_runtime set search_path = pg_catalog, vms_mvp;
alter role vms_mvp_runtime set statement_timeout = '12s';
grant usage on schema vms_mvp to vms_mvp_runtime;
grant execute on function
 vms_mvp.account(text,jsonb,uuid,text),
 vms_mvp.visits(text,jsonb,uuid),
 vms_mvp.history(text,jsonb,uuid),
 vms_mvp.passes(text,jsonb,uuid),
 vms_mvp.visitor(text,jsonb),
 vms_mvp.cleanup()
to vms_mvp_runtime;

-- PUBLIC grants are inherited even by NOINHERIT logins. Fail closed instead
-- of revoking anyone else's permissions if existing application data is open.
do $$
begin
 if exists (
   select from pg_class c join pg_namespace n on c.relnamespace=n.oid
   where c.relkind in ('r','p','v','m','f')
     and n.nspname not in ('pg_catalog','information_schema')
     and n.nspname not like 'pg\_%'
     and has_schema_privilege('vms_mvp_runtime', n.oid, 'usage')
     and has_table_privilege('vms_mvp_runtime', c.oid, 'select,insert,update,delete,truncate')
 ) then
   raise exception 'Runtime role has unexpected table access';
 end if;
end $$;
