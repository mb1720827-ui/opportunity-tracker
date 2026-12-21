"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { BANKS, GROUP_ORDER, groupOf, planBanks, type BankRow } from "@/lib/holdings";
import { ngxPrices, refreshPrices, searchMarkets, type Match, type Price } from "@/lib/prices";
import { isPushEndpoint, notify } from "@/lib/push";
import { lagosDayStart } from "@/lib/status";
import { QUESTIONS_PER_DAY } from "@/lib/whatif";
import { createClient } from "@/lib/supabase/server";

// Every action runs as the signed-in user, so row-level security decides which rows it can touch.

export interface FormState {
  error?: string;
  message?: string;
  value?: string;
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) return { error: error.message === "Invalid login credentials" ? "That email and password don't match." : error.message, value: email };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Holdings and topics ----------

/** "" means not set. Accepts "1,250.50". */
const Amount = z
  .string()
  .transform((s) => s.replace(/[,\s₦$]/g, ""))
  .pipe(z.union([z.literal("").transform(() => null), z.coerce.number<string>().positive().max(1e12)]));
const Holding = z.object({ quantity: Amount, cost: Amount });
const NewItem = z.object({ market: z.enum(["ngx", "us", "crypto", "topic"]), ref: z.string().trim().min(1).max(120), symbol: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120), sector: z.string().max(80).optional() });
const BAD_AMOUNT = "Use numbers above zero, such as 250 or 1,043.50. Leave both empty to only follow it.";

export async function search(query: string): Promise<Match[]> {
  await requireUser();
  const q = z.string().trim().min(2).max(60).safeParse(query);
  return q.success ? searchMarkets(q.data) : [];
}

export async function addItem(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser();
  const item = NewItem.safeParse(Object.fromEntries(form));
  if (!item.success) return { error: "Pick something from the list first." };
  const amounts = Holding.safeParse({ quantity: form.get("quantity") ?? "", cost: form.get("cost") ?? "" });
  if (!amounts.success) return { error: BAD_AMOUNT };
  const { sector, ...fields } = item.data;
  const { error } = await supabase.from("opp_items").insert({ ...fields, ...amounts.data, grp: groupOf(fields.market, fields.ref, sector) });
  if (error) return { error: error.code === "23505" ? `${item.data.symbol} is already on your list.` : "Couldn't add that. Try again." };
  // The worker sees this within a minute and looks for news about the new item.
  await Promise.all([supabase.from("opp_state").upsert({ requested_at: new Date().toISOString() }), refreshPrices(supabase).catch(() => undefined)]);
  revalidatePath("/", "layout");
  return { message: `${item.data.symbol} added.` };
}

export interface BankOption {
  ref: string;
  name: string;
  price: number | null;
  held: boolean;
}

/** The quick-add banks with today's prices. A bank already on the list (held or followed) can't be added again. */
export async function bankPrices(): Promise<BankOption[]> {
  const supabase = await requireUser();
  const [prices, rows] = await Promise.all([ngxPrices().catch(() => new Map<string, Price>()), supabase.from("opp_items").select("ref").eq("market", "ngx")]);
  const held = new Set((rows.data ?? []).map((r: { ref: string }) => r.ref));
  return BANKS.map((b) => ({ ...b, price: prices.get(b.ref)?.price ?? null, held: held.has(b.ref) }));
}

const BankRows = z.array(z.object({ ref: z.string().max(20), amount: z.string().max(30), unit: z.enum(["shares", "ngn"]) })).max(BANKS.length);

/** Adds several banks at once, or none if any row is wrong. Naira amounts are turned into shares at a fresh price. */
export async function addBanks(rows: BankRow[]): Promise<FormState> {
  const supabase = await requireUser();
  const parsed = BankRows.safeParse(rows);
  if (!parsed.success) return { error: "Pick banks from the list." };
  const [prices, existing] = await Promise.all([ngxPrices().catch(() => new Map<string, Price>()), supabase.from("opp_items").select("ref").eq("market", "ngx")]);
  if (existing.error) return { error: "Couldn't add those. Try again." };
  const plan = planBanks(parsed.data, prices, new Set(existing.data.map((r: { ref: string }) => r.ref)));
  if (!plan.rows) return { error: plan.error };
  const now = new Date().toISOString();
  const { error } = await supabase.from("opp_items").insert(
    plan.rows.map((r) => {
      const p = prices.get(r.ref);
      return { ...r, price: p?.price ?? null, change_pct: p?.change_pct ?? null, priced_at: p ? now : null };
    }),
  );
  if (error) return { error: error.code === "23505" ? "One of those banks is already on your list." : "Couldn't add those. Try again." };
  // The worker sees this within a minute and looks for news about the new banks.
  await supabase.from("opp_state").upsert({ requested_at: now });
  revalidatePath("/", "layout");
  const n = plan.rows.length;
  return { message: `Added ${n} ${n === 1 ? "bank" : "banks"}.` };
}

export async function updateItem(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser();
  const id = z.uuid().parse(form.get("id"));
  const amounts = Holding.safeParse({ quantity: form.get("quantity") ?? "", cost: form.get("cost") ?? "" });
  if (!amounts.success) return { error: BAD_AMOUNT };
  const grp = z.enum(GROUP_ORDER as [string, ...string[]]).safeParse(form.get("grp"));
  if (!grp.success) return { error: "Pick a group from the list." };
  // A price typed in by the owner replaces the one taken on the day a naira amount was added.
  const costChanged = String(amounts.data.cost ?? "") !== String(form.get("cost_was") ?? "");
  const { error } = await supabase.from("opp_items").update({ ...amounts.data, grp: grp.data, ...(costChanged ? { cost_from_add: false } : {}) }).eq("id", id);
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function removeItem(form: FormData) {
  const supabase = await requireUser();
  await supabase.from("opp_items").delete().eq("id", z.uuid().parse(form.get("id")));
  revalidatePath("/", "layout");
  redirect("/holdings");
}

// ---------- Prices, news and alerts ----------

/** Called by the page when prices are old. Skips the work if another tab has just done it. */
export async function updatePrices() {
  const supabase = await requireUser();
  const { data } = await supabase.from("opp_state").select("fx_at").maybeSingle();
  if (data?.fx_at && Date.now() - new Date(data.fx_at).getTime() < 5 * 60_000) return;
  await refreshPrices(supabase);
  revalidatePath("/", "layout");
}

export async function checkNews() {
  const supabase = await requireUser();
  await supabase.from("opp_state").upsert({ requested_at: new Date().toISOString() });
  revalidatePath("/", "layout");
}

export async function markAllRead() {
  const supabase = await requireUser();
  await supabase.from("opp_alerts").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/", "layout");
}

// ---------- What if ----------

export async function askWhatIf(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser();
  const question = String(form.get("question") ?? "").trim();
  if (question.length < 5 || question.length > 300) return { error: "Ask in 5 to 300 characters.", value: question };
  const { count, error: countError } = await supabase
    .from("opp_scenarios")
    .select("id", { count: "exact", head: true })
    .eq("kind", "question")
    .gte("created_at", lagosDayStart().toISOString());
  if (countError) return { error: "Couldn't send that. Try again.", value: question };
  if ((count ?? 0) >= QUESTIONS_PER_DAY) return { error: `You've asked ${QUESTIONS_PER_DAY} today. Ask again tomorrow.`, value: question };
  const { error } = await supabase.from("opp_scenarios").insert({ kind: "question", question, status: "waiting" });
  if (error) return { error: "Couldn't send that. Try again.", value: question };
  revalidatePath("/", "layout");
  return { message: "Sent. Your laptop's worker answers in a minute or two." };
}

// ---------- Phone alerts ----------

const Subscription = z.object({ endpoint: z.string().max(1000).refine(isPushEndpoint), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) });

export async function savePush(sub: z.input<typeof Subscription>): Promise<FormState> {
  const supabase = await requireUser();
  const parsed = Subscription.safeParse(sub);
  if (!parsed.success) return { error: "This browser's alert service isn't supported. Try Chrome, Edge, Firefox or Safari." };
  await supabase.from("opp_push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("opp_push_subscriptions").insert(parsed.data);
  if (error) return { error: "Couldn't turn on alerts. Try again." };
  const sent = await notify(supabase, { title: "Alerts are on", body: "High-impact news about what you hold will look like this.", url: "/" }).catch(() => 0);
  return sent ? { message: "Alerts are on. A test is on its way to this device." } : { error: "Alerts are saved, but the test didn't send. Turn them off and on again." };
}

export async function removePush(endpoint: string): Promise<FormState> {
  const supabase = await requireUser();
  await supabase.from("opp_push_subscriptions").delete().eq("endpoint", endpoint);
  return { message: "Alerts are off on this device." };
}
