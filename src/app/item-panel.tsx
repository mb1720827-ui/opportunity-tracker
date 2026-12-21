"use client";

import Link from "next/link";
import { useActionState } from "react";
import { money, percent } from "@/lib/format";
import type { Item } from "@/lib/types";
import { removeItem, updateItem, type FormState } from "./actions";
import { Amounts } from "./add-item";
import { primaryButton } from "./ui";

/** Shown above the stories when one item is picked. */
export function ItemPanel({ item }: { item: Item }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateItem, {});
  const { market, price, quantity, cost } = item;
  return (
    <section className="mb-6 rounded-2xl bg-wash p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-2xl">{item.name}</h2>
        <Link href="/" scroll={false} className="shrink-0 rounded-lg px-3 py-1.5 font-semibold text-cloth hover:bg-rule">
          Show everything
        </Link>
      </div>
      {price !== null && (
        <p className="mt-1">
          {money(price, market)} each.
          {quantity ? ` You hold ${quantity.toLocaleString("en-NG", { maximumFractionDigits: 8 })}, worth ${money(quantity * price, market)}.` : " You follow this but don't hold it."}
          {quantity && cost ? ` That is ${percent((price / cost - 1) * 100)} against the price you paid.` : ""}
        </p>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer py-1 font-semibold text-cloth">{market === "topic" ? "Stop following" : "Edit or remove"}</summary>
        <div className="mt-3 flex flex-col gap-4">
          {market !== "topic" && (
            <form action={action} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={item.id} />
              <Amounts key={`${quantity}:${cost}`} market={market} quantity={quantity} cost={cost} />
              {state.error && (
                <p role="alert" className="font-semibold text-down">
                  {state.error}
                </p>
              )}
              {state.message && <p role="status">{state.message}</p>}
              <button disabled={pending} className={`${primaryButton} self-start`}>
                {pending ? "Saving…" : "Save"}
              </button>
            </form>
          )}
          <form action={removeItem}>
            <input type="hidden" name="id" value={item.id} />
            <button className="rounded-lg border border-down bg-white px-4 py-2.5 font-semibold text-down hover:bg-down hover:text-white">Remove {item.symbol}</button>
          </form>
        </div>
      </details>
    </section>
  );
}
