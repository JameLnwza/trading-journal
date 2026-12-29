-- ============================================================================
-- Jun Trading Journal - Supabase schema
-- Run this entire file once in the Supabase SQL Editor.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. REFERENCE TABLES (user-configurable taxonomies)
-- ---------------------------------------------------------------------------

create table if not exists accounts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  broker              text,
  currency            text not null default 'USD',
  starting_balance    numeric(14,2) not null default 0,
  default_risk        numeric(14,2),
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

create table if not exists instruments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  symbol              text not null,
  display_name        text,
  category            text,
  tick_size           numeric,
  tick_value          numeric,
  default_size        numeric,
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  unique (user_id, symbol)
);

-- Your trading "schools". Single-select per trade.
create table if not exists strategies (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  description         text,
  color               text not null default '#6366f1',
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

-- Supporting reasons stacked on a setup. Multi-select per trade.
create table if not exists confluences (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  category            text,
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

-- Discipline violations. Multi-select per trade.
create table if not exists rule_breaks (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  description         text,
  severity            int not null default 2 check (severity between 1 and 3),
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. DAILY PLAN (one per day, many trades hang off it)
-- ---------------------------------------------------------------------------

create table if not exists daily_plans (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  plan_date           date not null,
  bias                text check (bias in ('bull','bear','neutral','no_trade')),
  key_levels          text,
  news_events         text,
  watchlist           text,
  max_trades          int,
  max_loss_r          numeric,
  premarket_mood      int check (premarket_mood between 1 and 5),
  premarket_energy    int check (premarket_energy between 1 and 5),
  notes               text,
  day_review          text,
  followed_plan       boolean,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (user_id, plan_date)
);

-- ---------------------------------------------------------------------------
-- 3. TRADES
-- ---------------------------------------------------------------------------

create table if not exists trades (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  plan_id             uuid references daily_plans(id) on delete set null,
  account_id          uuid references accounts(id) on delete set null,
  instrument_id       uuid references instruments(id) on delete set null,
  strategy_id         uuid references strategies(id) on delete set null,

  trade_date          date not null,
  symbol              text not null,
  direction           text not null check (direction in ('long','short')),
  session             text check (session in ('asia','london','ny_open','ny_pm','other')),

  -- PLAN (filled before / at entry)
  entry_price         numeric,
  stop_price          numeric,
  target_price        numeric,
  size                numeric,
  planned_risk        numeric,

  -- EXECUTION
  entry_time          timestamptz,
  exit_time           timestamptz,
  exit_price          numeric,
  pnl                 numeric,
  fees                numeric not null default 0,

  -- EXCURSION
  mae_price           numeric,
  mfe_price           numeric,

  -- OUTCOME
  outcome             text check (outcome in ('win','loss','breakeven')),
  exit_reason         text check (exit_reason in
                        ('tp_hit','sl_hit','manual_profit','manual_loss',
                         'trailed','be_stop','time_stop','other')),

  -- DISCIPLINE
  in_plan             boolean not null default true,
  followed_rules      boolean not null default true,

  -- PSYCHOLOGY
  mood_before         int check (mood_before between 1 and 5),
  confidence_before   int check (confidence_before between 1 and 5),
  mood_after          int check (mood_after between 1 and 5),

  -- REVIEW (free text, written in Chinese)
  setup_notes         text,
  execution_notes     text,
  lesson              text,
  improvement         text,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- DERIVED: R-multiple maths, computed by Postgres
  risk_per_unit numeric generated always as (
    case when entry_price is not null and stop_price is not null
           and entry_price <> stop_price
         then abs(entry_price - stop_price) end
  ) stored,

  planned_rr numeric generated always as (
    case when entry_price is not null and stop_price is not null
           and target_price is not null and entry_price <> stop_price
         then abs(target_price - entry_price) / abs(entry_price - stop_price) end
  ) stored,

  r_multiple numeric generated always as (
    case when entry_price is not null and stop_price is not null
           and exit_price is not null and entry_price <> stop_price
         then (case when direction = 'long'
                    then exit_price - entry_price
                    else entry_price - exit_price end)
              / abs(entry_price - stop_price) end
  ) stored,

  mae_r numeric generated always as (
    case when entry_price is not null and stop_price is not null
           and mae_price is not null and entry_price <> stop_price
         then (case when direction = 'long'
                    then mae_price - entry_price
                    else entry_price - mae_price end)
              / abs(entry_price - stop_price) end
  ) stored,

  mfe_r numeric generated always as (
    case when entry_price is not null and stop_price is not null
           and mfe_price is not null and entry_price <> stop_price
         then (case when direction = 'long'
                    then mfe_price - entry_price
                    else entry_price - mfe_price end)
              / abs(entry_price - stop_price) end
  ) stored
);

create index if not exists trades_user_date_idx on trades (user_id, trade_date desc);
create index if not exists trades_strategy_idx  on trades (user_id, strategy_id);
create index if not exists trades_plan_idx      on trades (plan_id);

-- ---------------------------------------------------------------------------
-- 4. JOIN TABLES (multi-select)
-- ---------------------------------------------------------------------------

create table if not exists trade_confluences (
  trade_id      uuid not null references trades(id) on delete cascade,
  confluence_id uuid not null references confluences(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  primary key (trade_id, confluence_id)
);

create table if not exists trade_rule_breaks (
  trade_id      uuid not null references trades(id) on delete cascade,
  rule_break_id uuid not null references rule_breaks(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  primary key (trade_id, rule_break_id)
);

-- ---------------------------------------------------------------------------
-- 5. SCREENSHOTS
-- ---------------------------------------------------------------------------

create table if not exists trade_screenshots (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  trade_id      uuid references trades(id) on delete cascade,
  plan_id       uuid references daily_plans(id) on delete cascade,
  storage_path  text not null,
  kind          text check (kind in ('before','after','htf','other')) default 'other',
  caption       text,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  constraint screenshot_has_parent check (trade_id is not null or plan_id is not null)
);

create index if not exists screenshots_trade_idx on trade_screenshots (trade_id);
create index if not exists screenshots_plan_idx  on trade_screenshots (plan_id);

-- ---------------------------------------------------------------------------
-- 6. PERIODIC REVIEWS (week / month / quarter / year ritual)
-- ---------------------------------------------------------------------------

create table if not exists reviews (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  period_type   text not null check (period_type in ('week','month','quarter','year')),
  period_start  date not null,
  what_worked   text,
  what_didnt    text,
  focus_next    text,
  -- Five self-rated process dimensions, 1-5. All behavioural, all in your
  -- control — outcomes (net R, win rate) are measured elsewhere, not rated.
  rating_plan        int check (rating_plan between 1 and 5),        -- wrote a plan and traded it
  rating_patience    int check (rating_patience between 1 and 5),    -- only my setups, no chasing, frequency in check
  rating_risk        int check (rating_risk between 1 and 5),        -- steady size, honoured SL, didn't move TP or cut early
  rating_recovery    int check (rating_recovery between 1 and 5),    -- held steady after losses, no revenge
  rating_journaling  int check (rating_journaling between 1 and 5),  -- logged every trade the same day
  -- Mean of whichever of the five are set, written by the app so it stays one
  -- queryable column for charting an overall-score trend.
  rating        numeric(2,1) check (rating between 1 and 5),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, period_type, period_start)
);

-- Widen period_type on databases created before 'quarter' existed. Idempotent.
alter table reviews drop constraint if exists reviews_period_type_check;
alter table reviews add constraint reviews_period_type_check
  check (period_type in ('week','month','quarter','year'));

-- Multi-dimensional ratings, added after the single `rating`. Idempotent.
alter table reviews alter column rating type numeric(2,1);
alter table reviews drop constraint if exists reviews_rating_check;
alter table reviews add constraint reviews_rating_check check (rating between 1 and 5);
alter table reviews add column if not exists rating_plan       int check (rating_plan between 1 and 5);
alter table reviews add column if not exists rating_patience   int check (rating_patience between 1 and 5);
alter table reviews add column if not exists rating_risk       int check (rating_risk between 1 and 5);
alter table reviews add column if not exists rating_recovery   int check (rating_recovery between 1 and 5);
alter table reviews add column if not exists rating_journaling int check (rating_journaling between 1 and 5);

-- ---------------------------------------------------------------------------
-- 6b. OBSERVATIONS - market phenomena noticed while trading.
--
--    Kept entirely apart from `trades`: nothing here feeds the trade stats,
--    the equity curve or the discipline split. An observation can optionally
--    point at the trade you took on it (`trade_id`); without one it is a
--    watch-only sighting. That split is the point — it answers "does this
--    phenomenon work?" (all sightings) separately from "do I make money
--    trading it?" (only the linked trades, scored by their own r_multiple).
-- ---------------------------------------------------------------------------

-- The patterns being tracked. Owner-editable, like strategies.
create table if not exists phenomena (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  description         text,
  color               text not null default '#06b6d4',
  sort_order          int not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

create table if not exists observations (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  -- Null while it is still an unsorted note; it joins the stats once tagged.
  phenomenon_id       uuid references phenomena(id) on delete set null,
  -- Null = watched only. Deleting the trade keeps the observation.
  trade_id            uuid references trades(id) on delete set null,
  observed_on         date not null,
  observed_time       time,
  symbol              text,
  session             text check (session in ('asia','london','ny_open','ny_pm','other')),
  -- The direction the phenomenon pointed to.
  direction           text check (direction in ('long','short')),
  -- Did it do what you expected? Null = not known yet.
  result              text check (result in ('played_out','failed','unclear')),
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists observations_user_date_idx  on observations (user_id, observed_on desc);
create index if not exists observations_phenomenon_idx on observations (phenomenon_id);
create index if not exists observations_trade_idx      on observations (trade_id);

-- Screenshots can hang off an observation too.
alter table trade_screenshots
  add column if not exists observation_id uuid references observations(id) on delete cascade;
create index if not exists screenshots_observation_idx on trade_screenshots (observation_id);
alter table trade_screenshots drop constraint if exists screenshot_has_parent;
alter table trade_screenshots add constraint screenshot_has_parent
  check (trade_id is not null or plan_id is not null or observation_id is not null);

-- ---------------------------------------------------------------------------
-- 7. ENRICHED VIEW - adds intra-day sequence + previous outcome.
--    Powers "revenge trade" and "trade #4 of the day" analysis.
-- ---------------------------------------------------------------------------

create or replace view trades_enriched as
select
  t.*,
  row_number() over (
    partition by t.user_id, t.trade_date
    order by coalesce(t.entry_time, t.created_at), t.created_at
  )::int as seq_no,
  lag(t.outcome) over (
    partition by t.user_id, t.trade_date
    order by coalesce(t.entry_time, t.created_at), t.created_at
  ) as prev_outcome
from trades t;

alter view trades_enriched set (security_invoker = on);

-- ---------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY - every table is private to its owner
-- ---------------------------------------------------------------------------

do $rls$
declare tbl text;
begin
  foreach tbl in array array[
    'accounts','instruments','strategies','confluences','rule_breaks',
    'daily_plans','trades','trade_confluences','trade_rule_breaks',
    'trade_screenshots','reviews','phenomena','observations'
  ] loop
    execute format('alter table %I enable row level security', tbl);
    execute format('drop policy if exists own_rows on %I', tbl);
    execute format(
      'create policy own_rows on %I for all
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', tbl);
  end loop;
end
$rls$;

-- ---------------------------------------------------------------------------
-- 9. updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function touch_updated_at() returns trigger
language plpgsql as $fn$
begin
  new.updated_at = now();
  return new;
end
$fn$;

drop trigger if exists trades_touch on trades;
create trigger trades_touch before update on trades
  for each row execute function touch_updated_at();

drop trigger if exists plans_touch on daily_plans;
create trigger plans_touch before update on daily_plans
  for each row execute function touch_updated_at();

drop trigger if exists reviews_touch on reviews;
create trigger reviews_touch before update on reviews
  for each row execute function touch_updated_at();

drop trigger if exists observations_touch on observations;
create trigger observations_touch before update on observations
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- 10. SEED - called once from the app after first login
-- ---------------------------------------------------------------------------

create or replace function seed_defaults()
returns void
language plpgsql
security definer
set search_path = public
as $seed$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  if exists (select 1 from strategies where user_id = uid) then
    return;
  end if;

  insert into accounts (user_id, name, broker, currency, sort_order) values
    (uid, 'Main',    null,     'USD', 1),
    (uid, 'Second',  null,     'USD', 2),
    (uid, 'Futures', null,     'USD', 3);

  -- tick_value is $ per 1.0 lot per tick_size move. These are standard contract
  -- specs (100oz gold, 5000oz silver, 100k FX); verify against your broker and
  -- edit in /settings. The trade form uses tick_size + tick_value to auto-fill
  -- Risk $ from entry / stop / size. USDJPY tick value moves with USDJPY, so it
  -- is left blank rather than pinned to a wrong constant.
  insert into instruments (user_id, symbol, display_name, category, tick_size, tick_value, default_size, sort_order) values
    (uid, 'MNQ',    'Micro Nasdaq 100', 'futures', 0.25,    0.50,  2,   1),
    (uid, 'XAUUSD', 'Gold',             'metals',  0.01,    1.00,  0.1, 2),
    (uid, 'XAGUSD', 'Silver',           'metals',  0.01,    50.00, 0.1, 3),
    (uid, 'NAS100', 'Nasdaq 100 CFD',   'indices', 0.1,     0.10,  0.1, 4),
    (uid, 'EURUSD', 'Euro / Dollar',    'forex',   0.00001, 1.00,  0.1, 5),
    (uid, 'USDJPY', 'Dollar / Yen',     'forex',   0.001,   null,  0.1, 6);

  insert into strategies (user_id, name, description, color, sort_order) values
    (uid, 'Strategy 1', 'Rename me in Settings', '#6366f1', 1),
    (uid, 'Strategy 2', 'Rename me in Settings', '#10b981', 2),
    (uid, 'Strategy 3', 'Rename me in Settings', '#f59e0b', 3),
    (uid, 'Strategy 4', 'Rename me in Settings', '#ec4899', 4);

  insert into confluences (user_id, name, category, sort_order) values
    (uid, 'Absorption',        'orderflow', 1),
    (uid, 'Bubble',            'orderflow', 2),
    (uid, 'TCISD',             'structure', 3),
    (uid, 'GEX Level',         'options',   4),
    (uid, 'Level Candle',      'structure', 5),
    (uid, 'Liquidity Sweep',   'structure', 6),
    (uid, 'HTF Trend Aligned', 'context',   7),
    (uid, 'Volume Imbalance',  'orderflow', 8);

  insert into rule_breaks (user_id, name, description, severity, sort_order) values
    (uid, 'Overtrading (OVT)',   'Traded past my daily trade limit',     3, 1),
    (uid, 'FOMO Entry',          'Chased, entered without full setup',   3, 2),
    (uid, 'Revenge Trade',       'Entered to win back a previous loss',  3, 3),
    (uid, 'Oversized',           'Position larger than my normal size',  3, 4),
    (uid, 'Moved TP',            'Changed target after entry',           2, 5),
    (uid, 'Moved SL',            'Widened stop after entry',             3, 6),
    (uid, 'Early Exit',          'Closed manually before TP or SL',      2, 7),
    (uid, 'Early Entry',         'Entered before the trigger confirmed', 2, 8),
    (uid, 'No Pre-market Plan',  'Traded without writing a plan',        2, 9),
    (uid, 'Ignored Invalidation','Setup was invalid but I stayed in',    3, 10);
end
$seed$;
