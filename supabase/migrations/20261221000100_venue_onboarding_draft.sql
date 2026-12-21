-- TS-VENUE-ONB-01A: workflow staging only; canonical venues/fields remain unchanged.
create table if not exists public.venue_onboarding_drafts (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid not null references public.users(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (organization_id, actor_user_id)
);
alter table public.venue_onboarding_drafts enable row level security;
revoke all on public.venue_onboarding_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.venue_onboarding_drafts to service_role;
-- No browser grants or policies. Server actions enforce identity and explicit
-- organization permissions on every read/write. No venue/field activation.
