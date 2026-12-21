-- 01B staging evidence; never a canonical asset or public media record.
-- Bounded compressed JPEGs stored with the review record for atomic save/delete.
create table if not exists public.venue_onboarding_evidence (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 actor_user_id uuid not null,
 field_id uuid,
 fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
 jpeg_base64 text not null check (length(jpeg_base64) between 16 and 600000),
 findings jsonb not null default '[]' check (jsonb_typeof(findings) = 'array'),
 review jsonb not null default '[]' check (jsonb_typeof(review) = 'array'),
 recognition_state text not null default 'not_requested' check (recognition_state in ('not_requested','processing','suggested','failed')),
 revision integer not null default 1 check (revision > 0),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now() + interval '30 days',
 foreign key (organization_id, actor_user_id) references public.venue_onboarding_drafts(organization_id,actor_user_id) on delete cascade,
 unique (organization_id,actor_user_id,fingerprint)
);
alter table public.venue_onboarding_evidence enable row level security;
revoke all on public.venue_onboarding_evidence from public, anon, authenticated;
grant select, insert, update, delete on public.venue_onboarding_evidence to service_role;
create or replace function public.limit_onboarding_evidence() returns trigger language plpgsql set search_path = '' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.organization_id::text || ':' || new.actor_user_id::text,0));
 if (select count(*) from public.venue_onboarding_evidence where organization_id=new.organization_id and actor_user_id=new.actor_user_id) >= 30 then
   raise exception 'Onboarding photo limit reached';
 end if;
 return new;
end; $$;
revoke all on function public.limit_onboarding_evidence() from public, anon, authenticated;
create trigger limit_onboarding_evidence before insert on public.venue_onboarding_evidence for each row execute function public.limit_onboarding_evidence();
