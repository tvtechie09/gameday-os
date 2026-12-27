-- Actual baseline smoke, not a simplified fixture and not live Auth.
begin;
insert into public.organizations(id,name,slug) values ('00000000-0000-4000-8000-000000000041','Fictional School Pilot','fictional-school-pilot');
insert into public.users(id,email,display_name) values ('00000000-0000-4000-8000-000000000042','pilot@example.invalid','Fictional Operator');
insert into public.venue_onboarding_drafts(organization_id,actor_user_id,payload) values
('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000042','{"name":"Fictional School Pilot","address":"Fictional location","timezone":"America/Chicago","description":"PRIVATE-PILOT-NOTE","fields":[{"id":"00000000-0000-4000-8000-000000000043","name":"Baseball","sport":"baseball"},{"id":"00000000-0000-4000-8000-000000000044","name":"Softball","sport":"softball"}]}');
set local role service_role;
do $$
declare org uuid:='00000000-0000-4000-8000-000000000041'; actor uuid:='00000000-0000-4000-8000-000000000042'; vid uuid; fid uuid:='00000000-0000-4000-8000-000000000043'; denied boolean:=false;
begin
 begin perform public.publish_onboarded_venue(org,actor,2,0,0); exception when others then denied:=true; end;
 if not denied then raise exception 'Stale revision accepted'; end if;
 vid:=public.publish_onboarded_venue(org,actor,1,0,0);
 if vid<>public.publish_onboarded_venue(org,actor,1,0,0) then raise exception 'Duplicate publication'; end if;
 if not exists(select 1 from public.get_onboarded_field_profile(fid) where field_name='Baseball') then raise exception 'Missing profile'; end if;
 if exists(select 1 from public.get_onboarded_field_profile(fid) p where to_jsonb(p)::text like '%PRIVATE-PILOT-NOTE%') then raise exception 'Private note exposed'; end if;
 perform public.set_onboarded_profile_visibility(org,actor,vid,false);
 if exists(select 1 from public.get_onboarded_field_profile(fid)) then raise exception 'Withdrawal failed'; end if;
 perform public.set_onboarded_profile_visibility(org,actor,vid,true);
 if not exists(select 1 from public.get_onboarded_field_profile(fid)) then raise exception 'Restore failed'; end if;
end $$;
reset role;
do $$
declare vid uuid;
begin
 select id into vid from public.venues where organization_id='00000000-0000-4000-8000-000000000041';
 if (select count(*) from public.fields where venue_id=vid and field_status='closed')<>2 then raise exception 'New fields not canonically closed'; end if;
 if exists(select 1 from public.venue_assets where venue_id=vid) or exists(select 1 from public.venue_gateway_enrollments where venue_id=vid) then raise exception 'Hardware activated'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','f') and
 (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) then raise exception 'Browser table privileges remain'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) then raise exception 'Browser function grants remain'; end if;
end $$;
rollback;
