# Opportunity Tracker

**Watches the news for what you hold, and explains what it could mean.**

Add your Nigerian shares, US shares and funds, crypto, and topics such as "CBN interest rate". Claude reads the news and
picks out the few stories that matter to them: what happened, which way it could push each price, how sure it is, and
what would settle it, with links to the reports. High-impact stories are sent to your phone. It also sums up the
week's markets and sets out what could happen next, including your own "what if" questions.

It explains; it never says buy or sell. In Nigeria, only advisers registered with the SEC may give investment advice.
The voice is still decisive: it sounds sure where the evidence is strong and names the past cases it rests on.

## Screens

Five tabs along the bottom:

- **Home:** what you hold in total, how much that moved this week, and the dollar rate. Each group of holdings (Bank
  stocks, Oil & gas, US tech…) is a thread with a dot for each story from the last 7 days, placed by whether it pushed
  prices down or up. Below: the 3 unread stories that matter most, last week's markets, and today's top What-if pick.
- **News:** every story, newest first. Filters: All, Yours (stories that touch something you hold), Central bank, Oil
  and Abroad. Tap **Why?** for the reason per holding, how sure it is, what would settle it, and the sources. **Mark all
  as read** and **Turn on alerts** (phone alerts) are here.
- **This week:** the NGX All-Share, gold in naira per gram, Brent crude, the naira per dollar, US tech (Nasdaq) and
  Bitcoin, each with its week change and how many weeks it has moved the same way. The daily run adds one line on the
  week and a note on what each move means for your holdings.
- **Open page (`/open`):** what signed-out visitors see. They pick from a fixed list (kept on their device) and see the
  stories that reach it. One shared set is drafted by Google Gemini at most every 3 hours, so it never uses your Claude
  plan and more visitors don't mean more AI use. Needs `GEMINI_API_KEY` on Vercel.
- **What if:** ask a question such as "What if the CBN cuts its rate in February?" (up to 10 a day). The laptop's
  worker answers in a minute or two. Each morning after 7:00 it also picks up to 3 events coming up. Every answer sets
  out two outcomes, what tends to gain or lose in each (big, some or little), and the past cases and sources behind it.
- **Holdings:** your items by group, with value, week change, today's change and gain. **Add a holding or topic**
  searches every market. Bank shares have a quicker way: tap the banks, then type how many shares or how much in naira.
  A naira amount buys whole shares at today's price, and that price is taken as what you paid, so gain counts from the
  day you added it. **Sign out** is here too.

## How it works

```
laptop worker, every hour ──► prices (NGX, Yahoo, CoinGecko, dollar rate) ──► price alerts (plain rules)
                          ├─► markets for This week (daily closes kept 60 days)
                          └─► headlines (7 news feeds + a Google News search per item)
                                └─► Claude drafts stories ──► checks ──► alert level (plain rules) ──► phone alert
laptop worker, daily after 7:00 Lagos ──► Claude writes the week's line, market notes and up to 3 What-if picks
laptop worker, every minute ──► answers the oldest waiting What-if question
web app (phone or computer) ──► your holdings in naira, the stories, the week, What-if, and refreshed prices
```

- **Claude only drafts.** It runs through Claude Code on your laptop, on your Claude plan, with web search as its only
  tool. Plain TypeScript then drops any story without a real source or that reads as advice, and sets the alert level.
  What-if answers get the same advice check: one line of advice and the whole answer is dropped.
- **Claude first.** Only when your Claude usage limit is reached does the worker use the free models through FreeLLMAPI
  (the `free` Claude Code profile, with the FreeLLMAPI app open). Stories drafted that way say so. If neither answers,
  headlines wait for the next check.
- **High impact** means a large effect (about 5% or more) on something you hold, with at least medium confidence.
  Price alerts start at a 5% daily move for shares and 8% for crypto.
- **Amounts stay private.** Claude and the news searches see which items are on your list, never how much you hold or
  what you paid. The same goes for What-if questions.
- **When the laptop is off,** no new stories, phone alerts or What-if answers arrive. When it is back, it catches up on
  the last 3 days of news and answers the questions that waited.
  Prices still refresh when you open the app.
- **Shared Supabase project** with Stride and Takeaway (same login). Tables start with `opp_`, and row-level security
  limits everyone to their own rows.

NGX prices (afx.kwayisi.org) and Yahoo prices are unofficial and free. If one breaks, the app keeps the last price and
says what didn't load.

## Set up

1. **Database:** run the files in `supabase/migrations/` in order (`20261219220000_opp.sql`, then
   `20261221120000_redesign.sql`) in the Supabase SQL Editor. Both are safe to run again.
2. **Settings:** copy `.env.example` to `.env.local` and fill it in.
3. **Web app:** deploy to Vercel with the first five settings (not the `OPP_` ones).
4. **Worker:** `npm install`, then `npm run worker -- --once` to test it. To start it at every login:
   `powershell -ExecutionPolicy Bypass -File worker\install-autostart.ps1`. It logs to `worker.log`.
5. **Phone:** open the app and choose **Turn on alerts**. On iPhone, add it to the home screen first.

## Development

```bash
npm run dev
npm test && npm run lint && npx tsc --noEmit && npm run build
npm run worker -- --dry          # real news and Claude with sample holdings, no database
npm run worker -- --dry-digest   # the daily run with sample holdings, printed
npm run worker -- --dry-ask "What if oil falls to $50?"   # one What-if question, printed
```

## License

MIT. See [LICENSE](LICENSE).
