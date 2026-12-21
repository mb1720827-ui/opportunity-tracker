"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { refreshPrices, searchMarkets, type Match } from "@/lib/prices";
import { isPushEndpoint, notify } from "@/lib/push";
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
const NewItem = z.object({ market: z.enum(["ngx", "us", "crypto", "topic"]), ref: z.string().trim().min(1).max(120), symbol: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120) });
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
  const { error } = await supabase.from("opp_items").insert({ ...item.data, ...amounts.data });
  if (error) return { error: error.code === "23505" ? `${item.data.symbol} is already on your list.` : "Couldn't add that. Try again." };
  // The worker sees this within a minute and looks for news about the new item.
  await Promise.all([supabase.from("opp_state").upsert({ requested_at: new Date().toISOString() }), refreshPrices(supabase).catch(() => undefined)]);
  revalidatePath("/");
  return { message: `${item.data.symbol} added.` };
}

export async function updateItem(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser();
  const id = z.uuid().parse(form.get("id"));
  const amounts = Holding.safeParse({ quantity: form.get("quantity") ?? "", cost: form.get("cost") ?? "" });
  if (!amounts.success) return { error: BAD_AMOUNT };
  const { error } = await supabase.from("opp_items").update(amounts.data).eq("id", id);
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/");
  return { message: "Saved." };
}

export async function removeItem(form: FormData) {
  const supabase = await requireUser();
  await supabase.from("opp_items").delete().eq("id", z.uuid().parse(form.get("id")));
  revalidatePath("/");
  redirect("/");
}

// ---------- Prices, news and alerts ----------

/** Called by the page when prices are old. Skips the work if another tab has just done it. */
export async function updatePrices() {
  const supabase = await requireUser();
  const { data } = await supabase.from("opp_state").select("fx_at").maybeSingle();
  if (data?.fx_at && Date.now() - new Date(data.fx_at).getTime() < 5 * 60_000) return;
  await refreshPrices(supabase);
  revalidatePath("/");
}

export async function checkNews() {
  const supabase = await requireUser();
  await supabase.from("opp_state").upsert({ requested_at: new Date().toISOString() });
  revalidatePath("/");
}

export async function markAllRead() {
  const supabase = await requireUser();
  await supabase.from("opp_alerts").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/");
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
