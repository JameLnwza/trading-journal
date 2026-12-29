# Jun Trading Journal

[繁體中文](README.md) | English

A personal trading journal built to be **backtested**, not just written in.

Every trade is scored in **R** (risk multiples) rather than dollars, so MNQ and
XAUUSD can sit in the same statistic. Every trade also carries a **discipline
flag**, which lets the app answer the question a free-text journal never can:

> Is my system losing money, or are my habits?

![Dashboard: net R, equity curve, and rule-following versus rule-breaking results](docs/images/dashboard.jpg)

![Month calendar with daily and weekly totals](docs/images/calendar.jpg)

*Screenshots use made-up demo data.*

- **Next.js 15** (App Router, TypeScript, Tailwind v4)
- **Supabase** — Postgres, auth, and private screenshot storage
- **Vercel** — deploy target
- Installable as a PWA on phone and desktop

---

## Setup

You need a Supabase project and a Vercel account. Both are free.
Full click-by-click instructions live in [docs/SETUP.md](docs/SETUP.md).

The short version:

```bash
npm install
```

1. Create a Supabase project.
2. In its SQL Editor, run `supabase/schema.sql`, then `supabase/storage.sql`.
3. Copy `.env.local.example` to `.env.local` and fill in your project URL and
   anon key (Supabase → Project Settings → Data API).
4. `npm run dev`, open <http://localhost:3000>, and create your account.

On first login the app seeds your accounts, instruments, confluences and rule
breaks. Go to **Settings** and rename the four placeholder strategies to your
own systems.

---

## The data model

| Table | What it holds |
| --- | --- |
| `daily_plans` | One pre-market plan per day: bias, key levels, news, trade and loss limits, mood |
| `trades` | One row per trade. Plan levels, execution, discipline flags, psychology, review notes |
| `strategies` | Your systems. One per trade |
| `confluences` | Signals stacked behind an entry. Many per trade |
| `rule_breaks` | Your personal failure modes. Many per trade |
| `trade_screenshots` | Chart images in private storage |
| `reviews` | Week / month / year review notes |

`trades` computes five values in Postgres so they can never drift from the
prices they came from:

| Column | Meaning |
| --- | --- |
| `risk_per_unit` | `abs(entry - stop)` — one R |
| `planned_rr` | Reward-to-risk you were aiming for |
| `r_multiple` | What you actually made, in R |
| `mae_r` | Furthest the trade went against you |
| `mfe_r` | Furthest it went in your favour |

The `trades_enriched` view adds `seq_no` (which trade of the day this was) and
`prev_outcome` (how the previous one ended) — the two fields behind the
overtrading and revenge-trading analysis.

Row Level Security is on for every table; each row is readable only by the user
who owns it.

---

## Daily use

1. **Before the session** — write the plan at `/plans/<today>`: bias, levels,
   news, max trades, max loss in R.
2. **Per trade** — `/trades/new`. Entry, stop and target are what make the trade
   scoreable; without a stop price it cannot produce an R value.
3. **Be honest in section 5.** "Did I follow my rules" is the field the whole
   journal is built around.
4. **End of day** — reopen the plan and fill in the review.
5. **Weekly / monthly** — `/analytics`, switch the period, read the breakdowns.

MAE and MFE are optional but worth the extra ten seconds: they are what tells
you whether your stop is too tight or your target too early.

---

## Scripts

```bash
npm run dev        # local dev server
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # unit tests for metrics, dates, CSV, drafts and backups
node scripts/gen-icons.mjs   # regenerate PWA icons
```
