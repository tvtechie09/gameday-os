-- Synthetic, disposable PostgreSQL fixture ONLY. No connection to a hosted project.
create role anon;
create role authenticated;
create role service_role;
create table public.organizations(id uuid primary key);
create table public.users(id uuid primary key);
create table public.venues(id uuid primary key default gen_random_uuid(),organization_id uuid references public.organizations,id_dummy text,name text not null,address text,timezone text not null default 'America/Chicago',status text not null default 'Draft');
create table public.fields(id uuid primary key,organization_id uuid,venue_id uuid references public.venues,name text not null,sport_type text not null,status text,field_status text);
create table public.venue_zones(id uuid primary key,organization_id uuid,venue_id uuid references public.venues,name text,zone_type text);
create table public.venue_assets(id uuid primary key,organization_id uuid,venue_id uuid references public.venues,field_id uuid references public.fields,asset_name text,asset_type text,asset_category text,manufacturer text,model text,status text,integration_status text);
create table public.audit_logs(id uuid primary key default gen_random_uuid(),actor_user_id uuid,action text,resource_type text,resource_id uuid,scope_type text,scope_id uuid,metadata jsonb);
\ir ../../supabase/migrations/20261221000100_venue_onboarding_draft.sql
\ir ../../supabase/migrations/20261221000200_onboarding_equipment_evidence.sql
\ir ../../supabase/migrations/20261221000300_onboarding_inventory_coverage.sql
\ir ../../supabase/migrations/20261221000400_onboarding_automation_plan.sql
\ir ../../supabase/migrations/20261221000500_onboarding_publication.sql
insert into organizations values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into users values ('00000000-0000-4000-8000-000000000003'),('00000000-0000-4000-8000-000000000004');
insert into venue_onboarding_drafts(organization_id,actor_user_id,payload) values
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','{"name":"Fictional Venue","address":"Fictional address","timezone":"America/Chicago","description":"PRIVATE","fields":[{"id":"00000000-0000-4000-8000-000000000005","name":"A","sport":"baseball"}]}'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','{"name":"Fictional Venue","address":"Fictional address","timezone":"America/Chicago","fields":[{"id":"00000000-0000-4000-8000-000000000006","name":"B","sport":"softball"}]}');
do $$
declare v uuid; retry uuid; org uuid:='00000000-0000-4000-8000-000000000001'; actor uuid:='00000000-0000-4000-8000-000000000003'; field uuid:='00000000-0000-4000-8000-000000000005'; rejected boolean:=false;
begin
 if has_function_privilege('anon','public.publish_onboarded_venue(uuid,uuid,integer,integer,integer)','execute') or has_function_privilege('authenticated','public.set_onboarded_profile_visibility(uuid,uuid,uuid,boolean)','execute') then raise exception 'Browser mutation granted'; end if;
 v:=public.publish_onboarded_venue(org,actor,1,0,0);
 retry:=public.publish_onboarded_venue(org,actor,1,0,0);
 if v<>retry or (select count(*) from venues)<>1 or (select count(*) from fields)<>1 or (select count(*) from audit_logs)<>1 then raise exception 'Not idempotent'; end if;
 if not exists(select 1 from fields where id=field and field_status='closed') or not exists(select 1 from get_onboarded_field_profile(field) where field_name='A') then raise exception 'Field projection incorrect'; end if;
 begin perform public.publish_onboarded_venue(org,'00000000-0000-4000-8000-000000000004',1,0,0); exception when others then rejected:=true; end;
 if not rejected or (select count(*) from venues)<>1 then raise exception 'Duplicate not blocked'; end if;
 perform public.set_onboarded_profile_visibility(org,actor,v,false);
 if exists(select 1 from public.get_onboarded_field_profile(field)) then raise exception 'Withdrawal ineffective'; end if;
 perform public.set_onboarded_profile_visibility(org,actor,v,true);
 if not exists(select 1 from public.get_onboarded_field_profile(field)) then raise exception 'Restore ineffective'; end if;
 rejected:=false;
 begin perform public.set_onboarded_profile_visibility('00000000-0000-4000-8000-000000000002',actor,v,false); exception when others then rejected:=true; end;
 if not rejected then raise exception 'Cross tenant visibility changed'; end if;
end $$;
-- New tenant, shared zone, confirmed single asset and grouped observation.
insert into venue_onboarding_drafts(organization_id,actor_user_id,payload) values
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','{"name":"Second Fictional Venue","address":"Second address","timezone":"America/Chicago","fields":[{"id":"00000000-0000-4000-8000-000000000007","name":"C","sport":"baseball"},{"id":"00000000-0000-4000-8000-000000000008","name":"D","sport":"softball"}]}');
insert into venue_onboarding_inventory(organization_id,actor_user_id,parent_revision,payload) values
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',1,'{"zones":[{"id":"00000000-0000-4000-8000-000000000009","name":"Shared","fieldIds":["00000000-0000-4000-8000-000000000007","00000000-0000-4000-8000-000000000008"]}],"assets":[{"id":"00000000-0000-4000-8000-000000000010","name":"Speaker","category":"audio","manufacturer":"","model":"","quantity":1,"presence":"present","operation":"unverified","ownership":"unknown","lifecycle":"current","fieldIds":[],"zoneIds":["00000000-0000-4000-8000-000000000009"],"venueWide":false,"source":null},{"id":"00000000-0000-4000-8000-000000000011","name":"Camera group","category":"camera","quantity":null,"presence":"present","operation":"unverified","ownership":"unknown","lifecycle":"current","fieldIds":["00000000-0000-4000-8000-000000000007"],"zoneIds":[],"venueWide":false,"source":null}],"absences":[{"fieldId":"00000000-0000-4000-8000-000000000008","category":"lighting"}]}');
do $$
declare v uuid;
begin
 v:=public.publish_onboarded_venue('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',1,1,0);
 if (select count(*) from venue_assets where venue_id=v)<>1 or (select count(*) from venue_zone_field_coverage where venue_id=v)<>2 or (select count(*) from venue_asset_zone_coverage where venue_id=v)<>1 or (select count(*) from venue_field_capability_assessments where venue_id=v)<>1 then raise exception 'Coverage or grouped asset error'; end if;
 if exists(select 1 from venue_assets where venue_id=v and integration_status<>'not_configured') then raise exception 'Unexpected integration'; end if;
end $$;
