-- Multi-App SaaS Backbone Schema (Supabase / Postgres)
-- Scoped by app_id so one backend can serve multiple apps cleanly.
-- Hardened per 2026 Supabase RLS best practices:
--   * Explicit `to authenticated` role target clauses
--   * `(select auth.uid())` initPlan caching
--   * Zero client INSERT/UPDATE/DELETE policies on billing/ledger/outbox/users tables
--   * SECURITY DEFINER trigger locked down via REVOKE EXECUTE

create extension if not exists "pgcrypto";

-- Universal user directory shared across apps
create table if not exists public.saas_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'staff', 'admin')),
  suspended_at timestamptz,
  last_seen_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Universal multi-app cloud-save table (offline-to-cloud CRDT state sync)
create table if not exists public.saas_app_states (
  app_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (app_id, user_id)
);

create table if not exists public.saas_customers (
  app_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  provider text not null default 'stripe',
  provider_customer_id text not null,
  created_at timestamptz not null default now(),
  primary key (app_id, user_id),
  unique (app_id, provider_customer_id)
);

create table if not exists public.saas_subscriptions (
  app_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null default 'free',
  status text not null default 'free',
  provider text not null default 'stripe' check (provider in ('stripe', 'apple_iap', 'google_play', 'revenuecat', 'sandbox')),
  store_environment text not null default 'production',
  provider_subscription_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (app_id, user_id)
);

create index if not exists saas_subscriptions_status_idx
  on public.saas_subscriptions (app_id, status);

create table if not exists public.saas_usage_ledger (
  app_id text not null,
  subject_key text not null,
  metric text not null,
  bucket_date date not null default current_date,
  used integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (app_id, subject_key, metric, bucket_date)
);

create table if not exists public.saas_webhook_events (
  event_id text primary key,
  app_id text not null,
  provider text not null default 'stripe',
  event_type text not null,
  processed_at timestamptz not null default now()
);

create table if not exists public.saas_outbox (
  id uuid primary key default gen_random_uuid(),
  app_id text not null,
  dedupe_key text not null unique,
  channel text not null,
  recipient text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

create table if not exists public.saas_audit_log (
  id uuid primary key default gen_random_uuid(),
  app_id text not null,
  actor_hash text not null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Auto-provision saas_users whenever a Supabase Auth user is created or updates email.
create or replace function public.saas_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.saas_users (user_id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, 'User'), '@', 1))
  )
  on conflict (user_id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

revoke execute on function public.saas_handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_saas_auth_user_created on auth.users;
create trigger on_saas_auth_user_created
  after insert or update of email on auth.users
  for each row execute function public.saas_handle_new_auth_user();

-- Enable Row Level Security on every exposed table.
alter table public.saas_users enable row level security;
alter table public.saas_app_states enable row level security;
alter table public.saas_customers enable row level security;
alter table public.saas_subscriptions enable row level security;
alter table public.saas_usage_ledger enable row level security;
alter table public.saas_webhook_events enable row level security;
alter table public.saas_outbox enable row level security;
alter table public.saas_audit_log enable row level security;

-- Users: SELECT own row only. Mutations go through validated server routes (prevents role escalation).
drop policy if exists "saas_users_select_own" on public.saas_users;
create policy "saas_users_select_own"
  on public.saas_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- App states: users own their cloud-save blob per app_id.
drop policy if exists "saas_app_states_select_own" on public.saas_app_states;
create policy "saas_app_states_select_own"
  on public.saas_app_states
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "saas_app_states_insert_own" on public.saas_app_states;
create policy "saas_app_states_insert_own"
  on public.saas_app_states
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "saas_app_states_update_own" on public.saas_app_states;
create policy "saas_app_states_update_own"
  on public.saas_app_states
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "saas_app_states_delete_own" on public.saas_app_states;
create policy "saas_app_states_delete_own"
  on public.saas_app_states
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Customers: SELECT own row only. Writes are server-only (service_role).
drop policy if exists "saas_customers_select_own" on public.saas_customers;
create policy "saas_customers_select_own"
  on public.saas_customers
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Subscriptions: SELECT own row only. Zero client writes to prevent spoofing.
drop policy if exists "saas_subscriptions_select_own" on public.saas_subscriptions;
create policy "saas_subscriptions_select_own"
  on public.saas_subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Server-only tables (saas_usage_ledger, saas_webhook_events, saas_outbox, saas_audit_log)
-- intentionally have ZERO anon/authenticated policies; only service_role may access them.
