-- 01L: synthetic, disposable PostgreSQL only. Never run in hosted Supabase.
-- Already-created canonical schema from venue-publication-fixture.sql is required.
begin;
insert into organizations values ('00000000-0000-4000-8000-000000000041');
insert into users values ('00000000-0000-4000-8000-000000000042');
insert into venue_onboarding_drafts(organization_id,actor_user_id,payload) values
('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000042','{"name":"Fictional School Pilot","address":"Fictional location","timezone":"America/Chicago","description":"PRIVATE-PILOT-NOTE","fields":[{"id":"00000000-0000-4000-8000-000000000043","name":"Baseball","sport":"baseball"},{"id":"00000000-0000-4000-8000-000000000044","name":"Softball","sport":"softball"}]}');
-- Exercise service-role RPC boundary, not a session/auth simulation.
set local role service_role;
do $$
declare org uuid:='00000000-0000-4000-8000-000000000041'; operator_id uuid:='00000000-0000-4000-8000-000000000042'; baseball uuid:='00000000-0000-4000-8000-000000000043'; softball uuid:='00000000-0000-4000-8000-000000000044'; venue uuid; denied boolean:=false;
begin
 begin perform public.publish_onboarded_venue(org,operator_id,2,0,0); exception when others then denied:=true; end;
 if not denied then raise exception 'Stale revision published'; end if;
 venue:=public.publish_onboarded_venue(org,operator_id,1,0,0);
 if venue<>public.publish_onboarded_venue(org,operator_id,1,0,0) then raise exception 'Duplicate publication'; end if;
 if not exists(select 1 from public.get_onboarded_field_profile(baseball) where venue_name='Fictional School Pilot' and field_name='Baseball' and sport='baseball')
 or not exists(select 1 from public.get_onboarded_field_profile(softball) where field_name='Softball' and sport='softball') then raise exception 'Visitor projection differs'; end if;
 if exists(select 1 from public.get_onboarded_field_profile(baseball) p where to_jsonb(p)::text like '%PRIVATE-PILOT-NOTE%') then raise exception 'Private note exposed'; end if;
 denied:=false;
 begin perform public.set_onboarded_profile_visibility(org,'00000000-0000-4000-8000-000000000003',venue,false); exception when others then denied:=true; end;
 if not denied then raise exception 'Different actor withdrew profile'; end if;
 perform public.set_onboarded_profile_visibility(org,operator_id,venue,false);
 perform public.set_onboarded_profile_visibility(org,operator_id,venue,false);
 if exists(select 1 from public.get_onboarded_field_profile(baseball)) or exists(select 1 from public.get_onboarded_field_profile(softball)) then raise exception 'Withdrawal incomplete'; end if;
 perform public.set_onboarded_profile_visibility(org,operator_id,venue,true);
 if not exists(select 1 from public.get_onboarded_field_profile(baseball)) or not exists(select 1 from public.get_onboarded_field_profile(softball)) then raise exception 'Restoration incomplete'; end if;
end $$;
reset role;
do $$
declare org uuid:='00000000-0000-4000-8000-000000000041'; v uuid;
begin
 select id into v from public.venues where organization_id=org;
 if v is null or (select count(*) from public.venues where organization_id=org)<>1 or (select count(*) from public.fields where venue_id=v and field_status='closed')<>2 then raise exception 'Canonical pilot fields mismatch'; end if;
 if exists(select 1 from public.venue_assets where venue_id=v) or exists(select 1 from public.venue_gateway_enrollments where venue_id=v) or exists(select 1 from public.venue_onboarding_automation_plans where organization_id=org) then raise exception 'Software-only pilot acquired hardware or automation'; end if;
 if (select count(*) from public.audit_logs where resource_id=v and action='venue.onboarding.published')<>1 or (select count(*) from public.audit_logs where resource_id=v and action='venue.onboarding.profile_withdrawn')<>1 or (select count(*) from public.audit_logs where resource_id=v and action='venue.onboarding.profile_restored')<>1 then raise exception 'Audit idempotency mismatch'; end if;
 if has_function_privilege('anon','public.publish_onboarded_venue(uuid,uuid,integer,integer,integer)','execute') or has_function_privilege('authenticated','public.set_onboarded_profile_visibility(uuid,uuid,uuid,boolean)','execute') then raise exception 'Unsafe client RPC grant'; end if;
end $$;
rollback;
do $$
begin
 if exists(select 1 from public.organizations where id='00000000-0000-4000-8000-000000000041') or exists(select 1 from public.fields where id in ('00000000-0000-4000-8000-000000000043','00000000-0000-4000-8000-000000000044')) then raise exception 'Rehearsal cleanup failed'; end if;
end $$;
\echo '01L software-only operational rehearsal PASS (transaction rolled back)'
