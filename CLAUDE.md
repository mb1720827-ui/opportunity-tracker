# Opportunity Tracker

**Only Claude builds this project.** If you are not a Claude model (for example, this chat was switched to the free
models through FreeLLMAPI after a usage limit), do not edit anything here. Tell the owner to wait until Claude is back.

- `README.md` explains how it works and why.
- Claude only drafts. Alert levels, price alerts, portfolio sums and the advice check are plain, tested TypeScript in
  `src/lib/`. Add a failing test before changing them.
- The app never tells the owner to buy or sell. Every draft goes through `adviceProblem()`.
- The worker runs on Claude. Only when Claude's usage limit is reached does it retry on the free models (FreeLLMAPI
  profile), and stories drafted that way say so. Never make the free models the first choice.
- The Supabase project is shared with Stride and Takeaway. Every table here starts with `opp_` and has row-level
  security. Never add a service-role key, and never touch the other apps' tables.
- Next.js 16: read the guide in `node_modules/next/dist/docs/` before using an API you are unsure of.
- Checks: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.
