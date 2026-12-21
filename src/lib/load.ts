// What every screen reads: holdings, stories, the worker's state, and holdings grouped with their week's change.
import type { SupabaseClient } from "@supabase/supabase-js";
import { groupTotals, weekAgoFrom } from "./holdings";
import { ITEM_COLUMNS, type Alert, type Item, type State } from "./types";

export async function loadTracker(supabase: SupabaseClient) {
  const since = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10); // 20 days covers 5 trading days and holidays
  const [itemRows, alertRows, stateRow, dayRows] = await Promise.all([
    supabase.from("opp_items").select(ITEM_COLUMNS).order("created_at"),
    supabase.from("opp_alerts").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("opp_state").select("*").maybeSingle(),
    supabase.from("opp_market_days").select("symbol, day, close").gte("day", since),
  ]);
  if (itemRows.error || alertRows.error || stateRow.error || dayRows.error) throw new Error("Couldn't load your tracker.");
  const items = itemRows.data as Item[];
  const state = stateRow.data as State | null;
  const { weekAgo, from } = weekAgoFrom(dayRows.data as { symbol: string; day: string; close: number }[], items);
  const groups = groupTotals(items, state?.usd_ngn ?? null, weekAgo);
  return { items, alerts: alertRows.data as Alert[], state, groups, weekFrom: from };
}
