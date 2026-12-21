# Opportunity Tracker redesign: design

Date: 2026-12-21. Owner: the app's only user. Status: written for approval.
Source: the Design artifact "Opportunity tracker redesign" (Home, News, This week, What if, My holdings), built into
the existing app. Decisions the owner made are stated as theirs. Decisions marked **(call)** are Claude's, made so the
owner can check them; any can be changed.

## Intent

The owner wants the app to feel like the redesign: five clear screens that tell them what is happening to their money,
in a confident voice, instead of one long list of alerts. The current app's rule stays: it never tells the owner to buy
or sell. The redesign's buy/sell lines ("TAKE PROFIT", "add 10–20% more", "what to buy now") become plain statements of
what is happening and what it tends to mean for their holdings.

## Goals

- Five screens with a bottom tab bar: Home, News, This week, What if, Holdings.
- Holdings grouped by type (Bank stocks, Oil & gas, US tech…) with a value and weekly change per group.
- Adding Nigerian bank shares is quick: tap the banks, type an amount in shares or naira, add them all at once.
- News filters and a "Why?" on every story.
- A weekly view of the markets that matter to a Nigerian investor, from live prices.
- What if: the app picks 2–3 upcoming events each day, and the owner can ask their own "what if…".
- A decisive, confident voice that stays honest about how sure it is.

## Non-goals

- Holdings by type only (the owner chose shares, grouped by type).
- A ₦ "rough effect on your portfolio" figure on What if. A model can't size that honestly.
- Answering What-if questions while the laptop is off (the owner chose the laptop worker on the Claude plan).
- Trading, broker links, price targets.

## Anti-goals (a failure even if it works)

- Advice in disguise: lines that are buy/sell orders reworded to pass the check ("smart money is moving into T-bills").
- A voice surer than the evidence: "high confidence" on a guess, or free-model drafts that read as certain.
- Losing what works today: live prices, price alerts, news per share, notifications, the free-model backup, RLS.

## Constraints (unchanged from the current app)

- Only Claude builds this project (`CLAUDE.md`).
- The worker runs on Claude; FreeLLMAPI only at the Claude usage limit, and drafts made that way say so.
- The Supabase project is shared with Stride and Takeaway: every new table starts with `opp_`, has RLS with the
  "Owners manage their rows" policy, and there is no service-role key.
- Every model-written text goes through `adviceProblem()` before it is saved.
- Next.js 16 (App Router, Cache Components), Tailwind 4, Zod 4, Vitest, the laptop worker in `worker/`.
- The look stays the app's own: indigo cloth (#1d2460), thread (#5c66b3), Ojuju and Hanken Grotesk, turmeric
  (#ffc629) for what needs attention. **(call)** The redesign's white, Inter and blue are a common default; its layout
  and screens are what get built.

## Approaches

1. **Rebuild the screens inside the current app (picked by the owner).** Same project, database, worker and deploy.
   Adds pages, a few tables, and two worker jobs. Keeps every tested part.
2. Start a fresh project. Throws away the price feeds, news collection, advice check, notifications and fallback, which
   all work and have tests. No gain.
3. Move the AI work to the cloud so questions are answered when the laptop is off. Needs paid API usage or hourly
   cloud runs, so a question could wait an hour; the owner chose the laptop worker on their plan for this reason.

## What the owner decided

- Keep the no-advice rule; build the redesign; make it sound confident.
- Holdings stay by share, grouped by type on screen.
- Adding bank stocks is quicker; each amount has a shares / ₦ switch, because the owner knows some holdings as share
  counts and others as naira amounts.
- What if has both: the app's daily picks and the owner's own questions.
- The screens as played back (below), with nothing missing.

## Voice

The voice leads with what the news means for the owner's holdings, in short, plain, decisive sentences. Certainty
matches the evidence: a story's confidence word and "Why?" carry the doubt, so the headline line doesn't have to hedge.

| The redesign's line | The app's line |
| --- | --- |
| Keep your bank stocks. Move idle cash into T-bills. | Good news for your bank stocks: higher rates have lifted Nigerian bank profits before, and T-bill returns rise with them. |
| Don't sell in the panic. If the price steadies, add 10–20% more. | Down 9% on one CEO's investigation, not on weaker sales. The next 2–3 days show whether the market treats it as a one-off. |
| Sell about a quarter of your gold to lock in gains. | Gold is at a record in naira. It has tended to cool once nervous markets calm. |

Rules for every model-written text (added to `worker/prompt.md` and a new `worker/whatif.md`):

- Say what happened, what it tends to mean for the named holdings, and why. Name past cases when using them.
- Never tell the owner to act: no buy, sell, hold, keep, add, trim, wait, take profit, "consider", "you should",
  price targets or "what to do".
- Confidence must match the evidence; say what would change the picture.
- If a fact came from WebSearch, name the outlet. Never invent a figure or date.

`adviceProblem()` gets a failing test first for any new phrase it must catch (for example "lock in", "trim",
"consider buying"), then the pattern. It runs on stories, week notes and every scenario field.

UI words: "What matters today" (not "Act on these"), "Pushed up" / "Pushed down", "Tends to gain" / "Tends to lose",
"Big / Some / Little effect" for large / moderate / small, "Why?". The disclaimer stays on News, This week and What if.

## Screens

Routes **(call)**: `/` Home, `/news`, `/week`, `/what-if`, `/holdings`, plus `/login`. A fixed bottom tab bar on every
page. Separate routes so the back button works and a notification can open the right screen (`/news#<alert id>`).

### Home

```
[cloth panel: one thread per group, a dot per story touching it]
₦4.2m   +1.8% this week
Bank stocks  ₦1.9m  +2.4%
Oil & gas    ₦0.8m  −3.1%
What matters today (3)   → top 3 unread stories, newest high-level first
Last week   ASI ▼  Gold ▲  Brent ▼ …   → link to This week
What if: <the app's top pick>          → link to What if
```

- The cloth panel keeps today's design rules (dots left for down, right for up, ring for unclear, turmeric for a new,
  high-level, large-effect story), with threads per group instead of per share **(call)**.
- The total and the week's change: today's portfolio sum (`portfolio()`), and the change against the value from the
  stored daily closes 5 trading days ago. The NGX page gives only today's prices, so the worker stores one close a
  day for every held share (and the naira rate) in `opp_market_days`. Until a share has 6 stored days, the total and
  its group show today's change and say "week change from <date>" **(call)**. Groups use the same rule.

### News

```
[All] [Yours] [Central bank] [Oil] [Abroad]
Central bank · BusinessDay · 2h
CBN raises its rate by 0.5%
Good news for your bank stocks: higher rates have lifted …
Bank stocks ▲ big   NGX ▼ some      medium confidence  [Why?]
```

- Filters: All; Yours (a story with an effect on any share you hold); Central bank; Oil; Abroad. Each story gets a
  `category` from Claude: `central_bank`, `oil`, `abroad`, `companies` or `economy`; the last two show under All only
  **(call)**. The design's "place" becomes the outlet name, which the app knows **(call)**.
- "Why?" opens the reasoning per holding, what to watch, the horizon, the confidence reason and the sources.
- Mark all as read and Check news now move here from the current page.

### This week

```
Week in one line: Nigerian stocks slipped, Bitcoin and gold climbed, oil fell.
NGX All-Share     225,815   −1.2%   down two weeks running   <what it means for your holdings>
Gold (₦ / gram)   …         +2.0%   …
Brent crude       $88.30    +4.1%
Naira per dollar  ₦1,394.8  +2.0%   (naira weaker)
US tech (Nasdaq)  24,978    +7.2%
Bitcoin           $45,148   +2.6%
```

- Prices: Yahoo chart (`BZ=F`, `GC=F`, `^IXIC`, `NGN=X`, `BTC-USD`, range 3mo, daily) and the NGX All-Share value from
  the kwayisi NGX page the app already reads. Gold per gram in naira = `GC=F` (USD per troy ounce) × `NGN=X` ÷ 31.1035.
- Week change = latest close against the close 5 trading days earlier. The trend line ("down two weeks running", "up
  three weeks running") counts consecutive weekly closes in the same direction, from 2 weeks up.
- The All-Share has only today's value, so the worker stores one close per day; until 6 trading days are stored it
  shows today's change and "week change from <date>" **(call)**.
- The one-line summary and the per-row "what it means" come from the daily run (below). Rows with no note show none.

### What if

```
[Ask your own: "what if the naira hits 2,000 to the dollar?"]   [Ask]
Your question · waiting, answered when your laptop's worker is on
CBN rate decision · Tue 23 Dec                      (the app's pick)
[Rate held] [Rate raised]
Tends to gain:  Bank stocks — big — why …
Tends to lose:  Oil & gas — little — why …
Based on: the 2023 and 2024 hikes … (sources)
```

- The app's picks: 2–3 scenarios, refreshed by the daily run; yesterday's picks are replaced.
- Your questions: kept newest first (the last 20 **(call)**); each shows waiting, answered, or why it failed. At most
  10 questions a day **(call)**, to protect plan usage; the form says how many are left.
- Each scenario: title, when (a date, or "not dated yet"), two outcomes. Each outcome: what tends to gain and lose among
  the owner's holdings with big / some / little and why, plus the past cases it rests on and sources. Confidence shown.
- Drafts from the free models say so, as stories do today.

### Holdings

- Groups with a combined value and week change; shares listed under each with amount, value, change and an alert label
  (today's item panel, reused). Topics the owner follows (for example "CBN interest rate") list under "Following" and
  count in no total.
- Tap a share to edit amount, what you paid, or its group, or to remove it.
- A share added in naira shows "gain since you added it" until the owner fills in what they paid.

### Add

```
Add what you own
[ Search a share, coin or topic ]

Nigerian banks: tap the ones you own
(Zenith ₦103) (GTCO ₦108.6) (Access ₦23.1) (UBA) (First HoldCo) (Stanbic)
(Fidelity) (FCMB) (Wema) (Sterling) (Ecobank) (Jaiz)
Zenith Bank       [ 500     ] [shares | ₦]
Access Holdings   [ 200,000 ] [shares | ₦]   ≈ 8,658 shares at ₦23.10
            [ Add 2 banks ]
```

- Banks: ZENITHBANK, GTCO, ACCESSCORP, UBA, FIRSTHOLDCO, STANBIC, FIDELITYBK, FCMB, WEMABANK, STERLINGNG, ETI,
  JAIZBANK (all on the NGX price page on 2026-12-21). The builder re-checks each against the page.
- Prices on the buttons come from the NGX page through a server action when the dialog opens. A bank the owner already
  holds shows as added and can't be tapped again.
- Shares is the default. With ₦: shares = amount ÷ today's price, rounded down to whole shares; under one share is
  refused with a message. What you paid is set to today's price and marked as "from the day you added it".
- One button adds all rows, all or nothing; each row validates like today's form. Search for any other share works as
  now.

## Groups

`src/lib/groups.ts`, pure and tested:
- NGX: a fixed map for the common listed shares: Bank stocks (the 12 above plus other banks on the list), Oil & gas
  (ARADEL, SEPLAT, OANDO, TOTAL, CONOIL, ETERNA, MRS…), Telecoms (MTNN, AIRTELAFRI), Cement & building (DANGCEM,
  BUACEMENT, WAPCO), Food & drink, Insurance; anything else is "Other NGX". The builder checks symbols against the page.
- US: "US tech" when Yahoo's search result says Technology or Communication Services, else "US stocks". Crypto:
  "Crypto". **(call)**
- Saved on the share when added; the owner can change it in Holdings.

## Data (one new migration, applied to the live database like the first)

- `opp_items`: add `grp text` and `cost_from_add boolean not null default false`. Existing rows get their group from
  the map in the migration's update or on the worker's next check **(call: worker, so the map lives in one place)**.
- `opp_alerts`: add `category text` with a check on the five values; null for old rows and price alerts.
- `opp_state`: add `markets jsonb` (latest snapshot of the six rows), `markets_at`, `week_line text`,
  `week_notes jsonb`, `digest_at`.
- New `opp_market_days` (user_id, symbol, day date, close numeric; primary key user_id + symbol + day): daily closes
  for the All-Share, the naira rate and every held share (symbol written as `market:ref`). Rows older than 60 days are
  purged with the old articles.
- New `opp_scenarios`: id, user_id, kind (`pick` | `question`), question (≤300 characters, only for questions),
  status (`waiting` | `done` | `failed`), title, when_text, summary, outcomes jsonb, sources jsonb (http(s) URLs only),
  confidence, free boolean, error, created_at, answered_at.
- Every new table: `opp_` prefix, RLS on, anon revoked, authenticated granted, the "Owners manage their rows" policy.

## Worker

- **Hourly check (today's, extended):** also fetches the six market rows, saves the snapshot to `opp_state.markets`,
  stores today's closes (All-Share, naira rate, every held share), and asks Claude for each story's `category` (one more field in `Story`).
- **Daily run:** on the first loop after 07:00 Africa/Lagos when `digest_at` is not today **(call)**. One Claude run
  with WebSearch: holdings (names and groups, no amounts), the last 7 days' story titles, and the week's market numbers.
  Returns the week line, a note per market row, and 2–3 scenario picks. Validated with Zod, then `adviceProblem()`; a
  failing note is dropped; a failing scenario is dropped and logged.
- **Questions:** the 60-second loop answers waiting questions one at a time, oldest first, between checks. One Claude
  run each, same scenario schema. Guard failure: status `failed`, "The answer drifted into advice. Ask it another way."
- All runs use `runClaude()`, so the free-model backup and its labels apply; the 10-minute run limit stays.

## Checks

- Unit tests first for: groups, naira-to-shares, week change and trend, gold per gram, the scenario schema and
  `toScenario` (index checks, URL checks, advice guard), category filters, new advice phrases.
- The stub end-to-end test (PGlite + the PostgREST stand-in) extended to: bank quick-add with a shares row and a ₦ row,
  each tab, asking a question and seeing it answered by a worker run, filters.
- A live dry run of the daily job and one question with real Claude; screenshots at 320 px and 390 px.
- `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm audit`.

## Left to the builder

Component structure; spacing and type scale within the cloth identity; empty states and their copy; the order of
rows inside a group; how the tab bar marks the current tab.

## Risks

- Plan usage: the daily run and questions add Claude runs on top of the hourly check.
- What-if quality on free models is weaker; those drafts are labelled.
- A slow free run can hit the 10-minute limit; the question then fails with that reason and can be asked again.
