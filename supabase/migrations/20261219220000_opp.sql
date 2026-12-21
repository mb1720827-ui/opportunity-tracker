-- Opportunity Tracker. Shares a Supabase project with Stride and Takeaway, so every table starts with opp_.

-- What the owner holds (quantity set) or follows (quantity null). Topics have no price.
create table if not exists public.opp_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  market text not null check (market in ('ngx', 'us', 'crypto', 'topic')),
  ref text not null check (length(ref) between 1 and 120), -- the price source's id: NGX ticker, Yahoo symbol, CoinGecko id
  symbol text not null check (length(symbol) between 1 and 120),
  name text not null check (length(name) between 1 and 120),
  quantity numeric check (quantity > 0),
  cost numeric check (cost >= 0), -- average price paid for one, in the market's currency
  price numeric,
  change_pct numeric,
  priced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, market, ref)
);

-- Headlines already seen, so each is analysed once.
create table if not exists public.opp_articles (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (length(key) between 1 and 200),
  title text not null,
  url text not null check (url ~ '^https?://'),
  source text not null,
  snippet text not null default '',
  published_at timestamptz not null,
  created_at timestamptz not null default now(),
  analysed_at timestamptz,
  primary key (user_id, key)
);
create index if not exists opp_articles_waiting on public.opp_articles (user_id, published_at desc) where analysed_at is null;

create table if not exists public.opp_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('news', 'price')),
  level text not null check (level in ('high', 'watch', 'info')),
  title text not null,
  summary text not null,
  effects jsonb not null default '[]'::jsonb,   -- [{ item_id, direction, size, reason }]
  horizon text,
  confidence text,
  confidence_reason text,
  watch_for jsonb not null default '[]'::jsonb, -- [string]
  sources jsonb not null default '[]'::jsonb,   -- [{ title, url, source }]
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, dedupe_key)
);
create index if not exists opp_alerts_recent on public.opp_alerts (user_id, created_at desc);

create table if not exists public.opp_state (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  usd_ngn numeric,
  fx_at timestamptz,
  news_at timestamptz,      -- last time the news was checked
  worker_at timestamptz,    -- last time the laptop worker was seen
  requested_at timestamptz, -- "Check news now"
  error text
);

-- Endpoints come from browsers, and the worker POSTs to them: allow only the browsers' push services (same rule as
-- isPushEndpoint() in src/lib/push.ts).
create table if not exists public.opp_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique
    check (endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['opp_items', 'opp_articles', 'opp_alerts', 'opp_state', 'opp_push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "Owners manage their rows" on public.%I', t);
    execute format(
      'create policy "Owners manage their rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
