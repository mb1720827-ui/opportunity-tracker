# Opportunity Tracker

**Watches the news for what you hold, and explains what it could mean.**

Add your Nigerian shares, US shares and funds, crypto, and topics such as "CBN interest rate". Claude reads the news and
picks out the few stories that matter to them: what happened, which way it could push each price, how sure it is, and
what would settle it, with links to the reports. High-impact stories are sent to your phone.

It explains; it never says buy or sell. In Nigeria, only advisers registered with the SEC may give investment advice.

## How it works

```
laptop worker, every hour ──► prices (NGX, Yahoo, CoinGecko, dollar rate) ──► price alerts (plain rules)
                          └─► headlines (7 news feeds + a Google News search per item)
                                └─► Claude drafts stories ──► checks ──► alert level (plain rules) ──► phone alert
web app (phone or computer) ──► your holdings in naira, the stories, and refreshed prices
```

- **Claude only drafts.** It runs through Claude Code on your laptop, on your Claude plan, with web search as its only
  tool. Plain TypeScript then drops any story without a real source or that reads as advice, and sets the alert level.
- **Claude first.** Only when your Claude usage limit is reached does the worker use the free models through FreeLLMAPI
  (the `free` Claude Code profile, with the FreeLLMAPI app open). Stories drafted that way say so. If neither answers,
  headlines wait for the next check.
- **High impact** means a large effect (about 5% or more) on something you hold, with at least medium confidence.
  Price alerts start at a 5% daily move for shares and 8% for crypto.
- **Amounts stay private.** Claude and the news searches see which items are on your list, never how much you hold or
  what you paid.
- **When the laptop is off,** no new stories or phone alerts arrive. It catches up on the last 3 days when it is back.
  Prices still refresh when you open the app.
- **Shared Supabase project** with Stride and Takeaway (same login). Tables start with `opp_`, and row-level security
  limits everyone to their own rows.

NGX prices (afx.kwayisi.org) and Yahoo prices are unofficial and free. If one breaks, the app keeps the last price and
says what didn't load.

## Set up

1. **Database:** run `supabase/migrations/20261219220000_opp.sql` in the Supabase SQL Editor.
2. **Settings:** copy `.env.example` to `.env.local` and fill it in.
3. **Web app:** deploy to Vercel with the first five settings (not the `OPP_` ones).
4. **Worker:** `npm install`, then `npm run worker -- --once` to test it. To start it at every login:
   `powershell -ExecutionPolicy Bypass -File worker\install-autostart.ps1`. It logs to `worker.log`.
5. **Phone:** open the app and choose **Turn on alerts**. On iPhone, add it to the home screen first.

## Development

```bash
npm run dev
npm test && npm run lint && npx tsc --noEmit && npm run build
npm run worker -- --dry   # real news and Claude with sample holdings, no database
```
