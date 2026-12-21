-- The redesign: holdings grouped by type, story categories, market rows, daily closes and What-if scenarios.
-- Same rules as the first migration: every table starts with opp_, has row-level security, and only its owner's rows.

alter table public.opp_items add column if not exists grp text;
alter table public.opp_items add column if not exists cost_from_add boolean not null default false; -- "what you paid" is the price on the day it was added in naira

alter table public.opp_alerts add column if not exists category text;
alter table public.opp_alerts drop constraint if exists opp_alerts_category_check;
alter table public.opp_alerts add constraint opp_alerts_category_check
  check (category in ('central_bank', 'oil', 'abroad', 'companies', 'economy'));

alter table public.opp_state add column if not exists markets jsonb;     -- latest This week rows
alter table public.opp_state add column if not exists markets_at timestamptz;
alter table public.opp_state add column if not exists week_line text;   -- the week in one line, from the daily run
alter table public.opp_state add column if not exists week_notes jsonb; -- what each market row means, from the daily run
alter table public.opp_state add column if not exists digest_at timestamptz;

-- One close a day for the All-Share, the naira rate and every held share ("ngx:GTCO"), for week changes.
create table if not exists public.opp_market_days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  symbol text not null check (length(symbol) <= 140),
  day date not null,
  close numeric not null check (close > 0),
  primary key (user_id, symbol, day)
);

-- What-if scenarios: the app's daily picks and the owner's own questions.
create table if not exists public.opp_scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('pick', 'question')),
  question text check (question is null or length(question) between 5 and 300),
  status text not null default 'waiting' check (status in ('waiting', 'done', 'failed')),
  title text,
  when_text text,
  summary text,
  outcomes jsonb,
  sources jsonb,
  confidence text check (confidence in ('low', 'medium', 'high')),
  free boolean not null default false,
  error text,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check ((kind = 'question') = (question is not null))
);
create index if not exists opp_scenarios_recent on public.opp_scenarios (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['opp_market_days', 'opp_scenarios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "Owners manage their rows" on public.%I', t);
    execute format(
      'create policy "Owners manage their rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
