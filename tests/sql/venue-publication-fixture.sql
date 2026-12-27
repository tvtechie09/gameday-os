-- Synthetic, disposable PostgreSQL fixture ONLY. No connection to a hosted project.
create role anon;
create role authenticated;
create role service_role;
create table public.organizations(id uuid primary key);
create table public.users(id uuid primary key);
create table public.venues(id uuid primary key default gen_random_uuid(),organization_id uuid references public.organizations,id_dummy text,name text not null,address text,timezone text not null default 'America/Chicago',status text not null default 'Draft');
create table public.fields(id uuid primary key,organization_id uuid,venue_id uuid references public.venues,name text not null,sport_type text not null,status text not null default 'Ready' check(status in ('Ready','Maintenance','Weather hold')),field_status text);
create table public.venue_zones(id uuid primary key,organization_id uuid,venue_id uuid references public.venues,name text,zone_type text);
create table public.venue_assets(id uuid primary key default gen_random_uuid(),organization_id uuid,venue_id uuid references public.venues,field_id uuid references public.fields,asset_name text,asset_type text,asset_category text,manufacturer text,model text,status text,integration_status text);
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

\ir ../../supabase/migrations/20261221000600_onboarding_gateway_enrollment.sql
do $$
declare org uuid:='00000000-0000-4000-8000-000000000002'; actor uuid:='00000000-0000-4000-8000-000000000003'; field uuid:='00000000-0000-4000-8000-000000000007'; other_field uuid:='00000000-0000-4000-8000-000000000008';
 venue uuid; gateway uuid; replacement uuid; second_gateway uuid; claim text:=repeat('a',64); secret_hash text:=repeat('b',64); denied boolean;
begin
 select venue_id into venue from public.venue_onboarding_publications where organization_id=org and actor_user_id=actor;
 if has_function_privilege('anon','public.start_venue_gateway_enrollment(uuid,uuid,uuid,uuid,text)','execute')
 or has_function_privilege('authenticated','public.claim_venue_gateway(uuid,text,text)','execute')
 or has_function_privilege('anon','public.heartbeat_venue_gateway(uuid,text,text,text,integer)','execute')
 or has_column_privilege('service_role','public.venue_gateway_enrollments','token_hash','select')
 or has_column_privilege('service_role','public.venue_gateway_enrollments','claim_hash','select') then raise exception 'Credential access or mutation granted'; end if;
 denied:=false;
 begin perform public.start_venue_gateway_enrollment(org,'00000000-0000-4000-8000-000000000004',venue,field,claim); exception when others then denied:=true; end;
 if not denied then raise exception 'Actor mismatch accepted'; end if;
 denied:=false;
 begin perform public.start_venue_gateway_enrollment(org,actor,venue,'00000000-0000-4000-8000-000000000005',claim); exception when others then denied:=true; end;
 if not denied then raise exception 'Cross tenant field accepted'; end if;
 gateway:=public.start_venue_gateway_enrollment(org,actor,venue,field,claim);
 if not exists(select 1 from venue_assets a where a.id=gateway and a.field_id=field and a.status='unknown' and a.integration_status='not_configured') then raise exception 'Canonical asset missing'; end if;
 denied:=false;
 begin perform public.start_venue_gateway_enrollment(org,actor,venue,field,claim); exception when others then denied:=true; end;
 if not denied then raise exception 'Duplicate gateway accepted'; end if;
 if public.heartbeat_venue_gateway(gateway,secret_hash,'wifi','0.1.0',1) or public.claim_venue_gateway(gateway,repeat('c',64),secret_hash) then raise exception 'Pre-pair auth accepted'; end if;
 if not public.claim_venue_gateway(gateway,claim,secret_hash) then raise exception 'Claim failed'; end if;
 if public.claim_venue_gateway(gateway,claim,secret_hash) then raise exception 'Claim replay accepted'; end if;
 if public.heartbeat_venue_gateway(gateway,claim,'wifi','0.1.0',1) or not public.heartbeat_venue_gateway(gateway,secret_hash,'cellular','0.1.0',42) then raise exception 'Device token scope incorrect'; end if;
 if not exists(select 1 from public.list_venue_gateways(org,actor,venue) where id=gateway and last_seen_at is not null and transport='cellular') then raise exception 'Telemetry missing'; end if;
 if exists(select 1 from public.list_venue_gateways('00000000-0000-4000-8000-000000000001',actor,venue)) then raise exception 'Cross tenant list'; end if;
 if (select count(*) from public.list_gateway_inventory_candidates(org,actor,venue) where category='audio')<>2 then raise exception 'Shared inventory candidates incorrect or duplicated'; end if;
 second_gateway:=public.start_venue_gateway_enrollment(org,actor,venue,other_field,repeat('d',64));
 if public.heartbeat_venue_gateway(second_gateway,secret_hash,'wifi','0.1.0',1) then raise exception 'Token used on another gateway'; end if;
 update public.venue_gateway_enrollments set claim_expires_at=clock_timestamp()-interval '1 second' where id=second_gateway;
 if public.claim_venue_gateway(second_gateway,repeat('d',64),repeat('e',64)) then raise exception 'Expired claim accepted'; end if;
 if public.revoke_venue_gateway('00000000-0000-4000-8000-000000000001',actor,venue,gateway) then raise exception 'Cross tenant revocation'; end if;
 if not public.revoke_venue_gateway(org,actor,venue,gateway) or not public.revoke_venue_gateway(org,actor,venue,gateway) or public.heartbeat_venue_gateway(gateway,secret_hash,'wifi','0.1.0',1) then raise exception 'Revocation failed'; end if;
 if exists(select 1 from venue_gateway_enrollments where id=gateway and (token_hash is not null or claim_hash is not null)) then raise exception 'Revocation did not remove credentials'; end if;
 replacement:=public.start_venue_gateway_enrollment(org,actor,venue,field,repeat('f',64));
 if replacement=gateway then raise exception 'Replacement reused identity'; end if;
 if exists(select 1 from fields where venue_id=venue and field_status<>'closed') then raise exception 'Gateway altered field status'; end if;
 if exists(select 1 from venue_assets where venue_id=venue and integration_status<>'not_configured') then raise exception 'Gateway activated integration'; end if;
 if exists(select 1 from audit_logs where metadata::text like '%'||secret_hash||'%' or metadata::text like '%'||claim||'%') then raise exception 'Credential audit leak'; end if;
end $$;

\ir ../../supabase/migrations/20261221000700_gateway_equipment_discovery.sql
do $$
declare org uuid:='00000000-0000-4000-8000-000000000002'; actor uuid:='00000000-0000-4000-8000-000000000003'; field uuid:='00000000-0000-4000-8000-000000000007';
 venue uuid; gateway uuid; asset uuid; job uuid; job2 uuid; h text:=repeat('7',64);
begin
 select venue_id into venue from public.venue_onboarding_publications where organization_id=org and actor_user_id=actor;
 select id into gateway from venue_gateway_enrollments where field_id=field and status='pending';
 select asset_id into asset from public.list_gateway_inventory_candidates(org,actor,venue) where field_id=field and category='audio';
 if public.approve_gateway_discovery(org,actor,venue,gateway,asset) is not null then raise exception 'Unpaired gateway approved'; end if;
 if not public.claim_venue_gateway(gateway,repeat('f',64),h) then raise exception 'Fixture claim failed'; end if;
 if has_function_privilege('anon','public.gateway_discovery_step(uuid,text,uuid,text)','execute') or has_function_privilege('authenticated','public.approve_gateway_discovery(uuid,uuid,uuid,uuid,uuid)','execute') or has_table_privilege('service_role','public.venue_gateway_discovery','insert') then raise exception 'Discovery grants unsafe'; end if;
 if public.approve_gateway_discovery('00000000-0000-4000-8000-000000000001',actor,venue,gateway,asset) is not null or public.approve_gateway_discovery(org,actor,venue,gateway,gateway) is not null then raise exception 'Unauthorized approval'; end if;
 job:=public.approve_gateway_discovery(org,actor,venue,gateway,asset);
 if job is null or public.approve_gateway_discovery(org,actor,venue,gateway,asset) is not null then raise exception 'Approval uniqueness'; end if;
 if public.gateway_discovery_step(gateway,h,job,'reachable') or public.gateway_discovery_step(gateway,repeat('8',64),job,'start') then raise exception 'Unapproved result or token accepted'; end if;
 if not public.gateway_discovery_step(gateway,h,job,'start') or public.gateway_discovery_step(gateway,h,job,'start') then raise exception 'Start replay'; end if;
 if not public.gateway_discovery_step(gateway,h,job,'reachable') or public.gateway_discovery_step(gateway,h,job,'unreachable') then raise exception 'Result replay'; end if;
 if not exists(select 1 from public.list_gateway_discovery(org,actor,venue) where id=job and result='reachable') or exists(select 1 from public.list_gateway_discovery('00000000-0000-4000-8000-000000000001',actor,venue)) then raise exception 'Result scope'; end if;
 job2:=public.approve_gateway_discovery(org,actor,venue,gateway,asset);
 update public.venue_gateway_discovery set expires_at=clock_timestamp()-interval '1 second' where id=job2;
 if public.gateway_discovery_step(gateway,h,job2,'start') then raise exception 'Expired approval accepted'; end if;
 job2:=public.approve_gateway_discovery(org,actor,venue,gateway,asset);
 if not public.gateway_discovery_step(gateway,h,job2,'start') then raise exception 'Second grant failed'; end if;
 perform public.revoke_venue_gateway(org,actor,venue,gateway);
 if public.gateway_discovery_step(gateway,h,job2,'reachable') then raise exception 'Revoked token accepted'; end if;
 if exists(select 1 from venue_assets where venue_id=venue and integration_status<>'not_configured') then raise exception 'Discovery activated equipment'; end if;
end $$;

\ir software-pilot-rehearsal.sql
