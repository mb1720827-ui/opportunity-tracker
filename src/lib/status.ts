import { ago } from "./format";
import type { State } from "./types";

export const isOlderThan = (iso: string, minutes: number, now = Date.now()) => now - new Date(iso).getTime() > minutes * 60_000;

/** One honest line about how current the news is. The worker reports in every minute, except during a check. */
export function newsStatus(state: State | null, now = Date.now()): { text: string; checking: boolean } {
  if (!state?.worker_at) return { text: "The worker on your laptop hasn't run yet, so there is no news so far.", checking: false };
  const checked = state.news_at ? `News checked ${ago(state.news_at, now)}.` : "The news hasn't been checked yet.";
  if (isOlderThan(state.worker_at, 15, now)) return { text: `${checked} Your laptop is off or offline. It will catch up on the last 3 days when it is back.`, checking: false };
  const asked = state.requested_at && (!state.news_at || new Date(state.requested_at) > new Date(state.news_at)) && !isOlderThan(state.requested_at, 15, now);
  if (asked) return { text: "Claude is checking the news. This takes a few minutes.", checking: true };
  return { text: [checked, state.error].filter(Boolean).join(" "), checking: false };
}
