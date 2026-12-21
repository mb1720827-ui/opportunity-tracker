import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { ago } from "@/lib/format";
import { nairaStrength } from "@/lib/markets";
import type { MarketRow, State } from "@/lib/types";
import { VALUE, weekText } from "@/lib/whatif";
import { DISCLAIMER } from "../../ui";

export default function Week() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WeekScreen />
    </Suspense>
  );
}

async function WeekScreen() {
  const supabase = await requireUser();
  const { data } = await supabase.from("opp_state").select("markets, markets_at, week_line, week_notes").maybeSingle();
  const state = data as Pick<State, "markets" | "markets_at" | "week_line" | "week_notes"> | null;
  const rows = state?.markets ?? [];

  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8">
      <h1 className="text-3xl">This week</h1>
      {state?.week_line && <p className="mt-3 font-display text-2xl leading-snug">{state.week_line}</p>}
      {rows.length ? (
        <>
          <ul className="mt-5 divide-y divide-rule border-y border-rule">
            {rows.map((r) => (
              <Row key={r.key} row={r} note={state?.week_notes?.[r.key]} />
            ))}
          </ul>
          {state?.markets_at && <p className="mt-3 text-sm text-muted">Prices from {ago(state.markets_at)}. They update with each news check.</p>}
        </>
      ) : (
        <p className="mt-4 max-w-[60ch] text-muted">The week&apos;s markets appear after your laptop&apos;s worker runs its next check.</p>
      )}
      <p className="mt-8 max-w-[68ch] text-sm text-muted">Past moves don&apos;t promise future ones. {DISCLAIMER}</p>
    </main>
  );
}

function Row({ row, note }: { row: MarketRow; note?: string }) {
  // For the naira, the colour follows the naira's own strength: more naira per dollar is a weaker naira.
  const strength = row.week_pct === null ? 0 : row.key === "naira" ? nairaStrength(row.week_pct) : row.week_pct;
  return (
    <li className="py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg">{row.label}</h2>
        <span className="font-semibold tabular-nums">{VALUE[row.unit](row.value)}</span>
      </div>
      <p className={`mt-0.5 font-semibold ${strength > 0 ? "text-up" : strength < 0 ? "text-down" : "text-muted"}`}>{weekText(row)}</p>
      {note && <p className="mt-1.5 max-w-[68ch]">{note}</p>}
    </li>
  );
}
