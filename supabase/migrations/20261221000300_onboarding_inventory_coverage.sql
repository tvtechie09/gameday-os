-- TS-VENUE-ONB-01C. Private draft + additive canonical field/zone coverage.
-- No existing assets rewritten or activated.
create table if not exists public.venue_onboarding_inventory (
 organization_id uuid not null, actor_user_id uuid not null,
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 revision integer not null default 1 check(revision>0),
 parent_revision integer not null check(parent_revision>0),
 updated_at timestamptz not null default now(),
 primary key (organization_id,actor_user_id),
 foreign key(organization_id,actor_user_id) references public.venue_onboarding_drafts(organization_id,actor_user_id) on delete cascade
);
alter table public.venue_onboarding_inventory enable row level security;
revoke all on public.venue_onboarding_inventory from public, anon, authenticated;
grant select,insert,update,delete on public.venue_onboarding_inventory to service_role;

-- Existing registry is canonical. Scope-composite FKs prevent cross-venue links.
create unique index if not exists venue_assets_scope_identity_idx on public.venue_assets(id,organization_id,venue_id);
create unique index if not exists fields_scope_identity_idx on public.fields(id,organization_id,venue_id);
create unique index if not exists venue_zones_scope_identity_idx on public.venue_zones(id,organization_id,venue_id);
create table if not exists public.venue_asset_field_coverage (
 organization_id uuid not null, venue_id uuid not null, asset_id uuid not null, field_id uuid not null,
 primary key(asset_id,field_id),
 foreign key(asset_id,organization_id,venue_id) references public.venue_assets(id,organization_id,venue_id) on delete cascade,
 foreign key(field_id,organization_id,venue_id) references public.fields(id,organization_id,venue_id) on delete cascade
);
create table if not exists public.venue_asset_zone_coverage (
 organization_id uuid not null, venue_id uuid not null, asset_id uuid not null, zone_id uuid not null,
 primary key(asset_id,zone_id),
 foreign key(asset_id,organization_id,venue_id) references public.venue_assets(id,organization_id,venue_id) on delete cascade,
 foreign key(zone_id,organization_id,venue_id) references public.venue_zones(id,organization_id,venue_id) on delete cascade
);
create table if not exists public.venue_zone_field_coverage (
 organization_id uuid not null, venue_id uuid not null, zone_id uuid not null, field_id uuid not null,
 primary key(zone_id,field_id),
 foreign key(zone_id,organization_id,venue_id) references public.venue_zones(id,organization_id,venue_id) on delete cascade,
 foreign key(field_id,organization_id,venue_id) references public.fields(id,organization_id,venue_id) on delete cascade
);
create table if not exists public.venue_asset_inventory_details (
 organization_id uuid not null, venue_id uuid not null, asset_id uuid primary key,
 category text not null check(category in ('scoreboard','camera','audio','lighting','network','display','weather','access_control','concessions','other','unknown')),
 presence text not null default 'unknown' check(presence in ('unknown','present')),
 operational_state text not null default 'unverified' check(operational_state in ('unverified','working','offline','degraded')),
 ownership text not null default 'unknown' check(ownership in ('unknown','venue','third_party')),
 lifecycle text not null default 'current' check(lifecycle in ('current','retired')),
 venue_wide boolean not null default false,
 replaces_asset_id uuid,
 verified_at timestamptz,
 verified_by uuid references public.users(id) on delete set null,
 check(presence='present' or operational_state='unverified'),
 check(replaces_asset_id is null or replaces_asset_id<>asset_id),
 foreign key(asset_id,organization_id,venue_id) references public.venue_assets(id,organization_id,venue_id) on delete cascade,
 foreign key(replaces_asset_id,organization_id,venue_id) references public.venue_assets(id,organization_id,venue_id)
);
create table if not exists public.venue_field_capability_assessments (
 organization_id uuid not null, venue_id uuid not null, field_id uuid not null,
 category text not null check(category in ('scoreboard','camera','audio','lighting','network','display','weather','access_control','concessions','other')),
 presence text not null check(presence in ('unknown','absent')),
 assessed_at timestamptz not null default now(),
 assessed_by uuid references public.users(id) on delete set null,
 primary key(field_id,category),
 foreign key(field_id,organization_id,venue_id) references public.fields(id,organization_id,venue_id) on delete cascade
);
-- These new canonical tables are private; no public reads or browser writes.
do $$ declare tab text; begin
 foreach tab in array array['venue_asset_field_coverage','venue_asset_zone_coverage','venue_zone_field_coverage','venue_asset_inventory_details','venue_field_capability_assessments'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from public, anon, authenticated',tab);
  execute format('grant select,insert,update,delete on public.%I to service_role',tab);
 end loop;
end $$;
-- 01F must transactionally map verified private drafts to canonical records,
-- enforce coverage/absence conflicts and preserve all existing integration status.
