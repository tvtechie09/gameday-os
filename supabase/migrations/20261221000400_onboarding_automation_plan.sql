-- TS-VENUE-ONB-01E: private review intentions, NOT installed workflows.
create table if not exists public.venue_onboarding_automation_plans (
 organization_id uuid not null,
 actor_user_id uuid not null,
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=100000),
 revision integer not null default 1 check(revision>0),
 inventory_revision integer not null check(inventory_revision>0),
 parent_revision integer not null check(parent_revision>0),
 updated_at timestamptz not null default now(),
 primary key(organization_id,actor_user_id),
 foreign key(organization_id,actor_user_id) references public.venue_onboarding_inventory(organization_id,actor_user_id) on delete cascade
);
alter table public.venue_onboarding_automation_plans enable row level security;
revoke all on public.venue_onboarding_automation_plans from public,anon,authenticated;
grant select,insert,update,delete on public.venue_onboarding_automation_plans to service_role;
-- No workflow or device state changes. 01F must map draft IDs to canonical targets
-- before collecting separate installation authorization.
