-- TS-VENUE-ONB-01M: catalog-only check, no application/identity rows or keys.
-- Execute only after verifying the dedicated staging project and reviewed migrations.
-- A PASS is not hosted auth, tenant isolation, credential, or release certification.
with
required_roles as (
  select count(*) = 3 as ok from pg_catalog.pg_roles
  where rolname in ('anon','authenticated','service_role')
),
base_tables(name) as (values
    ('organizations'),
    ('users'),
    ('venues'),
    ('fields'),
    ('venue_zones'),
    ('venue_assets'),
    ('audit_logs')
),
private_tables(name) as (values
    ('venue_onboarding_drafts'),
    ('venue_onboarding_evidence'),
    ('venue_onboarding_inventory'),
    ('venue_asset_field_coverage'),
    ('venue_asset_zone_coverage'),
    ('venue_zone_field_coverage'),
    ('venue_asset_inventory_details'),
    ('venue_field_capability_assessments'),
    ('venue_onboarding_automation_plans'),
    ('venue_onboarding_publications'),
    ('venue_gateway_enrollments'),
    ('venue_gateway_discovery')
),
rpc_names(signature) as (values
    ('publish_onboarded_venue(uuid,uuid,integer,integer,integer)'),
    ('set_onboarded_profile_visibility(uuid,uuid,uuid,boolean)'),
    ('get_onboarded_field_profile(uuid)'),
    ('start_venue_gateway_enrollment(uuid,uuid,uuid,uuid,text)'),
    ('claim_venue_gateway(uuid,text,text)'),
    ('heartbeat_venue_gateway(uuid,text,text,text,integer)'),
    ('revoke_venue_gateway(uuid,uuid,uuid,uuid)'),
    ('list_gateway_inventory_candidates(uuid,uuid,uuid)'),
    ('list_venue_gateways(uuid,uuid,uuid)'),
    ('approve_gateway_discovery(uuid,uuid,uuid,uuid,uuid)'),
    ('gateway_discovery_step(uuid,text,uuid,text)'),
    ('list_gateway_discovery(uuid,uuid,uuid)')
),
private_objects as (
  select name, pg_catalog.to_regclass('public.' || name) as oid from private_tables
),
rpc_objects as (
  select signature, pg_catalog.to_regprocedure('public.' || signature) as oid from rpc_names
),
checks as (
  select 'required_roles' as label, ok from required_roles
  union all
  select 'base:' || name, pg_catalog.to_regclass('public.' || name) is not null from base_tables
  union all
  select 'private:' || o.name,
    case when o.oid is null or not r.ok then false else
      exists (select 1 from pg_catalog.pg_class c where c.oid=o.oid and c.relkind='r' and c.relrowsecurity)
      and not pg_catalog.has_table_privilege('anon',o.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      and not pg_catalog.has_table_privilege('authenticated',o.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      and not pg_catalog.has_any_column_privilege('anon',o.oid,'SELECT,INSERT,UPDATE,REFERENCES')
      and not pg_catalog.has_any_column_privilege('authenticated',o.oid,'SELECT,INSERT,UPDATE,REFERENCES')
    end
  from private_objects o cross join required_roles r
  union all
  select 'rpc:' || o.signature,
    case when o.oid is null or not r.ok then false else
      pg_catalog.has_function_privilege('service_role',o.oid,'EXECUTE')
      and not pg_catalog.has_function_privilege('anon',o.oid,'EXECUTE')
      and not pg_catalog.has_function_privilege('authenticated',o.oid,'EXECUTE')
    end
  from rpc_objects o cross join required_roles r
  union all
  select 'gateway_secret_columns',
    case when o.oid is null or not r.ok then false
      when (select count(*) from pg_catalog.pg_attribute a where a.attrelid=o.oid
        and a.attname in ('token_hash','claim_hash') and not a.attisdropped) <> 2 then false
      else not pg_catalog.has_column_privilege('service_role',o.oid,'token_hash','SELECT')
       and not pg_catalog.has_column_privilege('service_role',o.oid,'claim_hash','SELECT')
    end
  from private_objects o cross join required_roles r where o.name='venue_gateway_enrollments'
  union all
  select 'gateway_discovery_direct_access',
    case when o.oid is null or not r.ok then false else
      not pg_catalog.has_table_privilege('service_role',o.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      and not pg_catalog.has_any_column_privilege('service_role',o.oid,'SELECT,INSERT,UPDATE,REFERENCES')
    end
  from private_objects o cross join required_roles r where o.name='venue_gateway_discovery'
)
select coalesce('FAIL: ' || string_agg(label, ', ' order by label) filter(where ok is distinct from true), 'PASS') as onboarding_catalog_readiness
from checks;
