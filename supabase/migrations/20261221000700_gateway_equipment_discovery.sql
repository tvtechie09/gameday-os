-- 01H: operator-approved single asset connectivity check; no remote targets or commands.
create table public.venue_gateway_discovery (
 id uuid primary key default gen_random_uuid(),
 gateway_id uuid not null references public.venue_gateway_enrollments(id) on delete cascade,
 asset_id uuid not null references public.venue_assets(id) on delete cascade,
 actor_id uuid not null references public.users(id),
 state text not null default 'approved' check(state in ('approved','started','complete','cancelled')),
 expires_at timestamptz not null default (clock_timestamp()+interval '10 minutes'),
 result text check(result in ('reachable','unreachable')),
 completed_at timestamptz,
 check ((state='complete')=(result is not null and completed_at is not null))
);
create unique index gateway_discovery_open on public.venue_gateway_discovery(gateway_id) where state in ('approved','started');
alter table public.venue_gateway_discovery enable row level security;
revoke all on public.venue_gateway_discovery from public,anon,authenticated,service_role;

create function public.approve_gateway_discovery(p_org uuid,p_actor uuid,p_venue uuid,p_gateway uuid,p_asset uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare g public.venue_gateway_enrollments%rowtype; job uuid;
begin
 select * into g from public.venue_gateway_enrollments e where e.id=p_gateway and e.organization_id=p_org and e.venue_id=p_venue and e.status='active' for update;
 if not found then return null; end if;
 if not exists(select 1 from public.venues v where v.id=p_venue and v.organization_id=p_org and v.status='Live')
 or not exists(select 1 from public.list_gateway_inventory_candidates(p_org,p_actor,p_venue) c where c.asset_id=p_asset and c.field_id=g.field_id) then return null; end if;
 update public.venue_gateway_discovery set state='cancelled' where gateway_id=g.id and state in ('approved','started') and expires_at<=clock_timestamp();
 if exists(select 1 from public.venue_gateway_discovery where gateway_id=g.id and state in ('approved','started')) then return null; end if;
 insert into public.venue_gateway_discovery(gateway_id,asset_id,actor_id) values(g.id,p_asset,p_actor) returning id into job;
 insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
 values(p_actor,'venue.gateway.discovery_approved','venue_asset',g.id,'organization',p_org,jsonb_build_object('jobId',job,'assetId',p_asset));
 return job;
end $$;
revoke all on function public.approve_gateway_discovery(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_gateway_discovery(uuid,uuid,uuid,uuid,uuid) to service_role;

create function public.gateway_discovery_step(p_gateway uuid,p_token_hash text,p_job uuid,p_step text)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.venue_gateway_enrollments%rowtype; d public.venue_gateway_discovery%rowtype;
begin
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_step is null or p_step not in ('start','reachable','unreachable') then return false; end if;
 select * into g from public.venue_gateway_enrollments e where e.id=p_gateway and e.status='active' and e.token_hash=p_token_hash
 and exists(select 1 from public.venues v where v.id=e.venue_id and v.organization_id=e.organization_id and v.status='Live') for update;
 if not found then return false; end if;
 select * into d from public.venue_gateway_discovery where id=p_job and gateway_id=g.id and expires_at>clock_timestamp() for update;
 if not found then return false; end if;
 if not exists(select 1 from public.list_gateway_inventory_candidates(g.organization_id,d.actor_id,g.venue_id) c where c.asset_id=d.asset_id and c.field_id=g.field_id) then return false; end if;
 if p_step='start' and d.state='approved' then
  update public.venue_gateway_discovery set state='started' where id=d.id;
  return true;
 elsif p_step in ('reachable','unreachable') and d.state='started' then
  update public.venue_gateway_discovery set state='complete',result=p_step,completed_at=clock_timestamp() where id=d.id;
  insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,scope_type,scope_id,metadata)
  values(null,'venue.gateway.discovery_completed','venue_asset',g.id,'organization',g.organization_id,jsonb_build_object('jobId',d.id,'assetId',d.asset_id,'result',p_step));
  return true;
 end if;
 return false;
end $$;
revoke all on function public.gateway_discovery_step(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.gateway_discovery_step(uuid,text,uuid,text) to service_role;

create function public.list_gateway_discovery(p_org uuid,p_actor uuid,p_venue uuid)
returns table(id uuid,gateway_id uuid,asset_id uuid,state text,expires_at timestamptz,result text,completed_at timestamptz)
language sql stable security definer set search_path='' as $$
 select d.id,d.gateway_id,d.asset_id,case when d.state in ('approved','started') and (d.expires_at<=now() or g.status<>'active') then 'cancelled' else d.state end,d.expires_at,d.result,d.completed_at
 from public.venue_gateway_discovery d join public.venue_gateway_enrollments g on g.id=d.gateway_id
 join public.venue_onboarding_publications p on p.organization_id=g.organization_id and p.venue_id=g.venue_id and g.field_id=any(p.field_ids)
 where p.organization_id=p_org and p.actor_user_id=p_actor and p.venue_id=p_venue
 order by d.expires_at desc limit 200;
$$;
revoke all on function public.list_gateway_discovery(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_gateway_discovery(uuid,uuid,uuid) to service_role;
