-- Dedicated software-only staging bootstrap only. Never apply to shared or production projects.
-- The browser must use verified Auth plus application server endpoints; no direct public schema data access in this pilot.
revoke all privileges on all tables in schema public from public, anon, authenticated;
revoke all privileges on all sequences in schema public from public, anon, authenticated;
revoke all privileges on all functions in schema public from public, anon, authenticated;
-- REVOKE at table level does not revoke separately granted column privileges.
do $$
declare item record;
begin
 for item in select c.relname, a.attname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 join pg_catalog.pg_attribute a on a.attrelid=c.oid where n.nspname='public' and c.relkind in ('r','p','v','m','f') and a.attnum>0 and not a.attisdropped loop
  execute format('revoke all privileges (%I) on table public.%I from public, anon, authenticated',item.attname,item.relname);
 end loop;
end $$;
-- Do not GRANT anything to service_role here: preserve the migrations' column/RPC boundaries.
