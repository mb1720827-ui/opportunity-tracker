import { ago } from "@/lib/format";
import type { Alert, Effect, Item, Size } from "@/lib/types";
import { CATEGORY } from "./ui";

const ARROW = { up: "▲", down: "▼", unclear: "◆" } as const;
const COLOUR = { up: "text-up", down: "text-down", unclear: "text-muted" } as const;
const PUSH = { up: "pushed up", down: "pushed down", unclear: "could go either way" } as const;
export const EFFECT: Record<Size, string> = { small: "little", moderate: "some", large: "big" };
const HORIZON: Record<string, string> = { days: "Likely to show within days.", weeks: "Likely to show over weeks.", months: "Likely to show over months." };

// A topic such as an interest rate rising is neither good nor bad, so it gets no colour.
const colourOf = (effect: Effect, item: Item) => (item.market === "topic" ? "text-ink" : COLOUR[effect.direction]);

/** "dated" shows the date instead of "2 h ago", for a page that is cached for hours. */
export function AlertItem({ alert, items, dated }: { alert: Alert; items: Map<string, Item>; dated?: boolean }) {
  // An item removed since the alert was made is left out.
  const effects = alert.effects.flatMap((effect) => {
    const item = items.get(effect.item_id);
    return item ? [{ effect, item }] : [];
  });
  const outlet = alert.sources[0]?.source;
  return (
    <li id={`a-${alert.id}`} className="scroll-mt-4 py-5">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {!alert.read_at && <span className="font-semibold text-ink">New</span>}
        {alert.category && <span>{CATEGORY[alert.category]}</span>}
        {outlet && <span>{outlet}</span>}
        <time dateTime={alert.created_at}>{dated ? new Date(alert.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }) : ago(alert.created_at)}</time>
        {alert.level === "high" && <span className="rounded bg-turmeric px-1.5 font-semibold text-ink">High impact</span>}
      </p>
      <h3 className="mt-1 text-xl leading-snug">{alert.title}</h3>
      <p className="mt-1.5 max-w-[68ch]">{alert.summary}</p>
      {alert.kind === "news" && (
        <>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            {effects.map(({ effect, item }) => (
              <span key={item.id} className={`font-semibold whitespace-nowrap ${colourOf(effect, item)}`}>
                {item.symbol} <span aria-hidden>{ARROW[effect.direction]}</span>
                <span className="sr-only">{PUSH[effect.direction]},</span> {EFFECT[effect.size]}
                <span className="sr-only"> effect</span>
              </span>
            ))}
            {alert.confidence && <span className="text-sm text-muted">{alert.confidence} confidence</span>}
          </p>
          <details className="mt-3 max-w-[68ch]">
            <summary className="cursor-pointer py-1 font-semibold text-cloth">Why?</summary>
            <div className="mt-2 flex flex-col gap-3 rounded-lg bg-wash p-4">
              <ul className="flex flex-col gap-2">
                {effects.map(({ effect, item }) => (
                  <li key={item.id}>
                    <strong className={`font-semibold ${colourOf(effect, item)}`}>
                      {item.symbol} {PUSH[effect.direction]}
                      {effect.direction !== "unclear" && `, ${EFFECT[effect.size]} effect`}.
                    </strong>{" "}
                    {effect.reason}
                  </li>
                ))}
              </ul>
              <p>
                <strong className="font-semibold">How sure:</strong> {alert.confidence_reason} {HORIZON[alert.horizon ?? ""]}
              </p>
              {alert.watch_for.length > 0 && (
                <div>
                  <p className="font-semibold">What would settle it</p>
                  <ul className="list-disc pl-5">
                    {alert.watch_for.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="font-semibold">Read the reports</p>
                <ul className="flex flex-col gap-1.5">
                  {alert.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-cloth underline underline-offset-2">
                        {s.title}
                      </a>{" "}
                      <span className="text-muted">({s.source})</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </>
      )}
    </li>
  );
}
