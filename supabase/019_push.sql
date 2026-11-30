-- Kun update 019: order notifications on the merchant's phone (installed Kun app / browser).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

-- Each phone or computer that turned on notifications. One row per device.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists push_subscriptions_store on public.push_subscriptions(store_id);

-- Platform keys the server creates by itself on first use (the notification signing key).
create table if not exists public.platform_secrets (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);

-- Only the server (service role) reads and writes these tables.
alter table public.push_subscriptions enable row level security;
alter table public.platform_secrets enable row level security;
grant all on public.push_subscriptions to service_role;
grant all on public.platform_secrets to service_role;
