-- Kun update 020: "who is looking at this product now" for the store's live notes.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
-- Until it runs, stores still show notes about recent orders; only the viewer count waits.

-- One row per visitor per product, refreshed every minute while the page is open.
create table if not exists public.live_views (
  product_id uuid not null,
  visitor text not null,
  store_id uuid not null references public.stores(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (product_id, visitor)
);
create index if not exists live_views_seen on public.live_views (product_id, seen_at);

-- Only the server (service role) reads and writes it.
alter table public.live_views enable row level security;
grant all on public.live_views to service_role;

-- Records this visitor and returns how many OTHER visitors had the product open
-- in the last 2 minutes. Old rows are cleared now and then.
create or replace function public.live_ping(p_store uuid, p_product uuid, p_visitor text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v text := left(p_visitor, 40);
  n integer;
begin
  insert into live_views (product_id, visitor, store_id, seen_at)
  values (p_product, v, p_store, now())
  on conflict (product_id, visitor) do update set seen_at = now();
  if random() < 0.05 then
    delete from live_views where seen_at < now() - interval '15 minutes';
  end if;
  select count(*) into n from live_views
  where product_id = p_product and visitor <> v and seen_at > now() - interval '2 minutes';
  return n;
end;
$$;

revoke all on function public.live_ping(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.live_ping(uuid, uuid, text) to service_role;
