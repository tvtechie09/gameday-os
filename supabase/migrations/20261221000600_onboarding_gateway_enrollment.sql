-- 01G: health-only companion registry to canonical venue_assets.
-- No token or pairing code plaintext; no hardware commands or network probing.
create table public.venue_gateway_enrollments (
 id uuid primary key,
 organization_id uuid not null,
 venue_id uuid not null,
 field_id uuid not null,
 created_by uuid not null references public.users(id),
 status text not null default 'pending' check(status in ('pending','active','revoked')),
 claim_hash text check(claim_hash ~ '^[0-9a-f]{64}$'),
 claim_expires_at timestamptz,
 token_hash text check(token_hash ~ '^[0-9a-f]{64}$'),
 last_seen_at timestamptz,
 transport text check(transport in ('unknown','ethernet','wifi','cellular')),
 agent_version text check(char_length(agent_version)<=24 and agent_version ~ '^[0-9]+[.][0-9]+[.][0-9]+$'),
 uptime_seconds integer check(uptime_seconds>=0),
 created_at timestamptz not null default now(),
 revoked_at timestamptz,
 foreign key(id,organization_id,venue_id) references public.venue_assets(id,organization_id,venue_id) on delete cascade,
 foreign key(field_id,organization_id,venue_id) references public.fields(id,organization_id,venue_id) on delete cascade,
 check((status='pending' and claim_hash is not null and claim_expires_at is not null and token_hash is null and revoked_at is null)
   or (status='active' and claim_hash is null and claim_expires_at is null and token_hash is not null and revoked_at is null)
   or (status='revoked' and claim_hash is null and claim_expires_at is null and token_hash is null and revoked_at is not null))
);
create unique index venue_gateway_active_field_idx on public.venue_gateway_enrollments(field_id) where status in ('pending','active');
create unique index venue_gateway_active_token_idx on public.venue_gateway_enrollments(token_hash) where status='active';
create index venue_gateway_scope_idx on public.venue_gateway_enrollments(organization_id,venue_id,field_id);
alter table public.venue_gateway_enrollments enable row level security;
revoke all on public.venue_gateway_enrollments from public,anon,authenticated,service_role;
-- Service may read only non-secret telemetry. All mutations via scoped RPCs.
grant select(id,organization_id,venue_id,field_id,created_by,status,claim_expires_at,last_seen_at,transport,agent_version,uptime_seconds,created_at,revoked_at) on public.venue_gateway_enrollments to service_role;

create function public.start_venue_gateway_enrollment(p_org uuid,p_actor uuid,p_venue uuid,p_field uuid,p_claim_hash text)
returns uuid language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if p_claim_hash is null or p_claim_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid claim'; end if;
 -- Receipt binding plus canonical field and live venue; no draft IDs or other actor's venue.
 perform 1 from public.venue_onboarding_publications p
 join public.fields f on f.id=p_field and f.venue_id=p.venue_id and f.organization_id=p.organization_id
 join public.venues v on v.id=p.venue_id and v.organization_id=p.organization_id
 where p.organization_id=p_org and p.actor_user_id=p_actor and p.venue_id=p_venue and p_field=any(p.field_ids) and v.status='Live' for share of p,f,v;
 if not found then raise exception 'Enrollment scope unavailable'; end if;
 -- Serialize per field; unique partial index remains the final concurrency guard.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gateway:'||p_field::text,0));
 if exists(select 1 from public.venue_gateway_enrollments where field_id=p_field and status in ('pending','active')) then raise exception 'Revoke existing gateway before enrolling another'; end if;
 insert into public.venue_assets(organization_id,venue_id,field_id,asset_name,asset_type,asset_category,status,integration_status)
 values(p_org,p_venue,p_field,'Townstand field gateway','network_equipment','networking','unknown','not_configured') returning id into gid;
 insert into public.venue_gateway_enrollments(id,organization_id,venue_id,field_id,created_by,claim_hash,claim_expires_at)
 values(gid,p_org,p_venue,p_field,p_actor,p_claim_hash,clock_timestamp()+interval '15 minutes');
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(p_actor,'venue.gateway.enrollment_started','venue_asset',gid,'organization',p_org,jsonb_build_object('venueId',p_venue,'fieldId',p_field));
 return gid;
end $$;
revoke all on function public.start_venue_gateway_enrollment(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.start_venue_gateway_enrollment(uuid,uuid,uuid,uuid,text) to service_role;

create function public.claim_venue_gateway(p_gateway uuid,p_claim_hash text,p_token_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.venue_gateway_enrollments%rowtype;
begin
 if p_claim_hash is null or p_token_hash is null or p_claim_hash !~ '^[0-9a-f]{64}$' or p_token_hash !~ '^[0-9a-f]{64}$' or p_claim_hash=p_token_hash then return false; end if;
 update public.venue_gateway_enrollments e set status='active',claim_hash=null,claim_expires_at=null,token_hash=p_token_hash
 where e.id=p_gateway and e.status='pending' and e.claim_hash=p_claim_hash and e.claim_expires_at>clock_timestamp()
   and exists(select 1 from public.venues v where v.id=e.venue_id and v.organization_id=e.organization_id and v.status='Live')
 returning e.* into g;
 if not found then return false; end if;
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(null,'venue.gateway.paired','venue_asset',g.id,'organization',g.organization_id,jsonb_build_object('fieldId',g.field_id));
 return true;
end $$;
revoke all on function public.claim_venue_gateway(uuid,text,text) from public,anon,authenticated;
grant execute on function public.claim_venue_gateway(uuid,text,text) to service_role;

create function public.heartbeat_venue_gateway(p_gateway uuid,p_token_hash text,p_transport text,p_version text,p_uptime integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.venue_gateway_enrollments%rowtype;
begin
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_transport is null or p_transport not in ('unknown','ethernet','wifi','cellular') or p_version is null or length(p_version)>24 or p_version !~ '^[0-9]+[.][0-9]+[.][0-9]+$' or p_uptime is null or p_uptime<0 then return false; end if;
 select * into g from public.venue_gateway_enrollments e where e.id=p_gateway and e.status='active' and e.token_hash=p_token_hash
   and exists(select 1 from public.venues v where v.id=e.venue_id and v.organization_id=e.organization_id and v.status='Live') for update;
 if not found then return false; end if;
 -- Server receive time only. Coalesce rapid retries; never change assets, scores, or field state.
 if g.last_seen_at is null or g.last_seen_at<=clock_timestamp()-interval '10 seconds' then
  update public.venue_gateway_enrollments set last_seen_at=clock_timestamp(),transport=p_transport,agent_version=p_version,uptime_seconds=p_uptime where id=g.id;
 end if;
 return true;
end $$;
revoke all on function public.heartbeat_venue_gateway(uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.heartbeat_venue_gateway(uuid,text,text,text,integer) to service_role;

create function public.revoke_venue_gateway(p_org uuid,p_actor uuid,p_venue uuid,p_gateway uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.venue_gateway_enrollments%rowtype;
begin
 select * into g from public.venue_gateway_enrollments e where e.id=p_gateway and e.organization_id=p_org and e.venue_id=p_venue
 and exists(select 1 from public.venue_onboarding_publications p where p.organization_id=p_org and p.actor_user_id=p_actor and p.venue_id=p_venue and e.field_id=any(p.field_ids))
 for update;
 if not found then return false; end if;
 if g.status='revoked' then return true; end if;
 update public.venue_gateway_enrollments set status='revoked',claim_hash=null,claim_expires_at=null,token_hash=null,revoked_at=clock_timestamp() where id=g.id;
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(p_actor,'venue.gateway.revoked','venue_asset',g.id,'organization',p_org,jsonb_build_object('fieldId',g.field_id));
 return true;
end $$;
revoke all on function public.revoke_venue_gateway(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.revoke_venue_gateway(uuid,uuid,uuid,uuid) to service_role;

-- Read-only inventory candidates. No address, serial, network details or connection
-- credentials. Presence is not vendor permission or proof of interface compatibility.
create function public.list_gateway_inventory_candidates(p_org uuid,p_actor uuid,p_venue uuid)
returns table(asset_id uuid,field_id uuid,asset_name text,category text,manufacturer text,model text)
language sql stable security definer set search_path='' as $$
 select distinct a.id,f.id,a.asset_name,d.category,a.manufacturer,a.model
 from public.venue_onboarding_publications p
 join public.fields f on f.venue_id=p.venue_id and f.organization_id=p.organization_id and f.id=any(p.field_ids)
 join public.venue_asset_inventory_details d on d.venue_id=p.venue_id and d.organization_id=p.organization_id and d.lifecycle='current' and d.presence='present'
 join public.venue_assets a on a.id=d.asset_id and a.venue_id=d.venue_id and a.organization_id=d.organization_id
 where p.organization_id=p_org and p.actor_user_id=p_actor and p.venue_id=p_venue
 and (d.venue_wide or a.field_id=f.id or exists(select 1 from public.venue_asset_field_coverage c where c.organization_id=p_org and c.venue_id=p_venue and c.asset_id=a.id and c.field_id=f.id)
 or exists(select 1 from public.venue_asset_zone_coverage c join public.venue_zone_field_coverage z on z.organization_id=c.organization_id and z.venue_id=c.venue_id and z.zone_id=c.zone_id where c.organization_id=p_org and c.venue_id=p_venue and c.asset_id=a.id and z.field_id=f.id));
$$;
revoke all on function public.list_gateway_inventory_candidates(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_gateway_inventory_candidates(uuid,uuid,uuid) to service_role;

create function public.list_venue_gateways(p_org uuid,p_actor uuid,p_venue uuid)
returns table(id uuid,field_id uuid,status text,claim_expires_at timestamptz,last_seen_at timestamptz,transport text,agent_version text,uptime_seconds integer,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select g.id,g.field_id,g.status,g.claim_expires_at,g.last_seen_at,g.transport,g.agent_version,g.uptime_seconds,g.created_at
 from public.venue_gateway_enrollments g join public.venue_onboarding_publications p on p.venue_id=g.venue_id and p.organization_id=g.organization_id and g.field_id=any(p.field_ids)
 where p.organization_id=p_org and p.actor_user_id=p_actor and p.venue_id=p_venue order by g.created_at desc;
$$;
revoke all on function public.list_venue_gateways(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_venue_gateways(uuid,uuid,uuid) to service_role;
