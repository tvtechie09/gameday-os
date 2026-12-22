-- 01F: atomic create-new publication, private receipt and revocable safe QR profile.
create table public.venue_onboarding_publications (
 organization_id uuid not null references public.organizations(id),
 actor_user_id uuid not null references public.users(id),
 venue_id uuid not null unique references public.venues(id),
 draft_revision integer not null,
 inventory_revision integer not null,
 plan_revision integer not null,
 field_ids uuid[] not null,
 public_enabled boolean not null default true,
 published_at timestamptz not null default now(),
 primary key(organization_id,actor_user_id)
);
alter table public.venue_onboarding_publications enable row level security;
revoke all on public.venue_onboarding_publications from public,anon,authenticated;
grant select on public.venue_onboarding_publications to service_role;

create function public.publish_onboarded_venue(p_org uuid,p_actor uuid,p_draft_revision integer,p_inventory_revision integer,p_plan_revision integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 d public.venue_onboarding_drafts%rowtype;
 inv public.venue_onboarding_inventory%rowtype;
 plan public.venue_onboarding_automation_plans%rowtype;
 receipt public.venue_onboarding_publications%rowtype;
 vid uuid; item jsonb; a jsonb; z jsonb; ref jsonb;
 field_ids uuid[]; covered uuid[]; zone_ids uuid[]; aid uuid; fid uuid; zid uuid;
 category text; kind text; eligible boolean;
begin
 -- One publication per private draft; same revisions retry without duplicate writes.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text||':'||p_actor::text,0));
 select * into receipt from public.venue_onboarding_publications where organization_id=p_org and actor_user_id=p_actor;
 if found then
  if receipt.draft_revision=p_draft_revision and receipt.inventory_revision=p_inventory_revision and receipt.plan_revision=p_plan_revision then return receipt.venue_id; end if;
  raise exception 'Existing publication; use canonical venue management';
 end if;
 select * into d from public.venue_onboarding_drafts where organization_id=p_org and actor_user_id=p_actor for update;
 if not found or d.revision<>p_draft_revision then raise exception 'Draft changed'; end if;
 select * into inv from public.venue_onboarding_inventory where organization_id=p_org and actor_user_id=p_actor for update;
 if coalesce(inv.revision,0)<>p_inventory_revision or (inv.revision is not null and inv.parent_revision<>d.revision) then raise exception 'Inventory changed'; end if;
 select * into plan from public.venue_onboarding_automation_plans where organization_id=p_org and actor_user_id=p_actor for update;
 if coalesce(plan.revision,0)<>p_plan_revision then raise exception 'Plan changed'; end if;
 if nullif(trim(d.payload->>'name'),'') is null or nullif(trim(d.payload->>'address'),'') is null or nullif(trim(d.payload->>'timezone'),'') is null or jsonb_array_length(d.payload->'fields') not between 1 and 100 then raise exception 'Incomplete draft'; end if;
 select array_agg((v->>'id')::uuid) into field_ids from jsonb_array_elements(d.payload->'fields') v;
 if cardinality(field_ids)<>(select count(distinct x) from unnest(field_ids) x) then raise exception 'Duplicate field'; end if;
 if exists(select 1 from jsonb_array_elements(d.payload->'fields') v where nullif(trim(v->>'name'),'') is null or v->>'sport' not in ('baseball','softball','soccer','football','lacrosse','basketball','volleyball','hockey','tennis','pickleball','track','other')) then raise exception 'Invalid field'; end if;
 if (select count(distinct lower(regexp_replace(trim(v->>'name'),'\s+',' ','g'))) from jsonb_array_elements(d.payload->'fields') v)<>cardinality(field_ids) then raise exception 'Duplicate field name'; end if;
 -- Serialize the new-venue duplicate check with ordinary venue writes.
 lock table public.venues in share row exclusive mode;
 if exists(select 1 from public.venues v where v.organization_id=p_org and (lower(regexp_replace(trim(v.name),'\s+',' ','g'))=lower(regexp_replace(trim(d.payload->>'name'),'\s+',' ','g')) or lower(regexp_replace(trim(v.address),'\s+',' ','g'))=lower(regexp_replace(trim(d.payload->>'address'),'\s+',' ','g')))) then raise exception 'Duplicate venue'; end if;
 -- Lock linked evidence until commit. Expired, changed, rejected or missing evidence fails closed.
 if inv.revision is not null then
  for a in select value from jsonb_array_elements(inv.payload->'assets') loop
   ref:=a->'source';
   if ref is not null and ref<>'null'::jsonb then
    perform 1 from public.venue_onboarding_evidence e where e.id=(ref->>'id')::uuid and e.organization_id=p_org and e.actor_user_id=p_actor and e.revision=(ref->>'revision')::integer and e.expires_at>clock_timestamp() and e.recognition_state<>'processing' and e.review->((ref->>'index')::integer)->>'decision'='confirmed' for share;
    if not found then raise exception 'Evidence no longer valid'; end if;
   end if;
  end loop;
 end if;
 -- No arbitrary URLs, descriptions, map notes, photos, or network data in public rows.
 insert into public.venues(organization_id,name,address,timezone,status) values(p_org,d.payload->>'name',d.payload->>'address',d.payload->>'timezone','Live') returning id into vid;
 for item in select value from jsonb_array_elements(d.payload->'fields') loop
  -- The canonical application status is field_status; legacy status has a different enum on older environments.
  insert into public.fields(id,organization_id,venue_id,name,sport_type,field_status)
   values((item->>'id')::uuid,p_org,vid,item->>'name',item->>'sport','closed');
 end loop;
 if inv.revision is not null then
  for z in select value from jsonb_array_elements(inv.payload->'zones') loop
   zid:=(z->>'id')::uuid;
   insert into public.venue_zones(id,organization_id,venue_id,name,zone_type) values(zid,p_org,vid,z->>'name','field_area');
   for fid in select value::uuid from jsonb_array_elements_text(z->'fieldIds') loop
    insert into public.venue_zone_field_coverage(organization_id,venue_id,zone_id,field_id) values(p_org,vid,zid,fid);
   end loop;
  end loop;
  for a in select value from jsonb_array_elements(inv.payload->'assets') loop
   aid:=(a->>'id')::uuid;
   select coalesce(array_agg(value::uuid),'{}'::uuid[]) into zone_ids from jsonb_array_elements_text(a->'zoneIds');
   select coalesce(array_agg(distinct x),'{}'::uuid[]) into covered from (
    select value::uuid x from jsonb_array_elements_text(a->'fieldIds')
    union select c.field_id from public.venue_zone_field_coverage c where c.organization_id=p_org and c.venue_id=vid and c.zone_id=any(zone_ids)
    union select unnest(field_ids) where (a->>'venueWide')::boolean
   ) q;
   eligible:=a->>'lifecycle'='current' and a->>'presence'='present' and a->>'quantity'='1' and cardinality(covered)>0;
   if eligible is not true then continue; end if;
   category:=case a->>'category' when 'scoreboard' then 'scoreboards' when 'display' then 'displays' when 'audio' then 'audio' when 'camera' then 'video' when 'network' then 'networking' when 'lighting' then 'lighting' else 'miscellaneous' end;
   kind:=case a->>'category' when 'scoreboard' then 'scoreboard' when 'display' then 'display' when 'audio' then 'speaker' when 'camera' then 'camera' when 'network' then 'network_equipment' when 'lighting' then 'lighting' else 'other' end;
   insert into public.venue_assets(id,organization_id,venue_id,field_id,asset_name,asset_type,asset_category,manufacturer,model,status,integration_status)
    values(aid,p_org,vid,case when cardinality(covered)=1 then covered[1] else null end,a->>'name',kind,category,nullif(a->>'manufacturer',''),nullif(a->>'model',''),'unknown','not_configured');
   insert into public.venue_asset_inventory_details(organization_id,venue_id,asset_id,category,presence,operational_state,ownership,lifecycle,venue_wide,verified_at,verified_by)
    values(p_org,vid,aid,a->>'category','present',a->>'operation',a->>'ownership','current',(a->>'venueWide')::boolean,now(),p_actor);
   for fid in select value::uuid from jsonb_array_elements_text(a->'fieldIds') loop
    insert into public.venue_asset_field_coverage(organization_id,venue_id,asset_id,field_id) values(p_org,vid,aid,fid);
   end loop;
   foreach zid in array zone_ids loop
    insert into public.venue_asset_zone_coverage(organization_id,venue_id,asset_id,zone_id) values(p_org,vid,aid,zid);
   end loop;
  end loop;
  for item in select value from jsonb_array_elements(inv.payload->'absences') loop
   insert into public.venue_field_capability_assessments(organization_id,venue_id,field_id,category,presence,assessed_by)
    values(p_org,vid,(item->>'fieldId')::uuid,item->>'category','absent',p_actor);
  end loop;
 end if;
 insert into public.venue_onboarding_publications(organization_id,actor_user_id,venue_id,draft_revision,inventory_revision,plan_revision,field_ids)
 values(p_org,p_actor,vid,p_draft_revision,p_inventory_revision,p_plan_revision,field_ids);
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(p_actor,'venue.onboarding.published','venue',vid,'organization',p_org,jsonb_build_object('draftRevision',p_draft_revision,'inventoryRevision',p_inventory_revision,'planRevision',p_plan_revision,'fieldCount',cardinality(field_ids)));
 return vid;
end $$;
revoke all on function public.publish_onboarded_venue(uuid,uuid,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.publish_onboarded_venue(uuid,uuid,integer,integer,integer) to service_role;

-- Revokes only the dedicated QR profile, without touching schedules, field conditions,
-- canonical assets, legacy public pages or workflow state. Reversible and audit-atomic.
create function public.set_onboarded_profile_visibility(p_org uuid,p_actor uuid,p_venue uuid,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare old_enabled boolean;
begin
 select public_enabled into old_enabled from public.venue_onboarding_publications where organization_id=p_org and actor_user_id=p_actor and venue_id=p_venue for update;
 if not found then raise exception 'Publication not found'; end if;
 if old_enabled=p_enabled then return p_enabled; end if;
 update public.venue_onboarding_publications set public_enabled=p_enabled where organization_id=p_org and actor_user_id=p_actor and venue_id=p_venue;
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(p_actor,case when p_enabled then 'venue.onboarding.profile_restored' else 'venue.onboarding.profile_withdrawn' end,'venue',p_venue,'organization',p_org,'{}');
 return p_enabled;
end $$;
revoke all on function public.set_onboarded_profile_visibility(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_onboarded_profile_visibility(uuid,uuid,uuid,boolean) to service_role;

-- Public visitor projection: service-role read, one statement for visibility/scope.
create function public.get_onboarded_field_profile(p_field uuid)
returns table(venue_name text,address text,timezone text,field_name text,sport text)
language sql stable security definer set search_path='' as $$
 select v.name,v.address,v.timezone,f.name,f.sport_type
 from public.fields f join public.venues v on v.id=f.venue_id and v.organization_id=f.organization_id
 join public.venue_onboarding_publications p on p.venue_id=v.id and p.organization_id=v.organization_id
 where f.id=p_field and f.id=any(p.field_ids) and p.public_enabled and v.status='Live';
$$;
revoke all on function public.get_onboarded_field_profile(uuid) from public,anon,authenticated;
grant execute on function public.get_onboarded_field_profile(uuid) to service_role;
