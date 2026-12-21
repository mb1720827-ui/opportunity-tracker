import Link from "next/link";
import type { Dot } from "@/lib/dots";
import { nairaShort, percent } from "@/lib/format";
import { groupSlug, type GroupTotal } from "@/lib/holdings";
import type { Direction, Size } from "@/lib/types";

const SIZE: Record<Size, string> = { small: "size-2", moderate: "size-3", large: "size-4" };
const MAX = 4;

function Side({ dots, className }: { dots: Dot[]; className?: string }) {
  return (
    <span className={`flex items-center gap-1.5 px-2.5 ${className ?? ""}`}>
      {dots.slice(0, MAX).map((d, i) => (
        <span key={i} className={`shrink-0 rounded-full ${SIZE[d.size]} ${d.high ? "bg-turmeric" : "bg-white"}`} />
      ))}
      {dots.length > MAX && <span className="text-sm text-on-cloth">+{dots.length - MAX}</span>}
    </span>
  );
}

/** One group on the cloth. The newest story sits closest to the thread. */
export function Thread({ dots }: { dots: Dot[] }) {
  const side = (d: Direction) => dots.filter((x) => x.direction === d);
  const [down, up, unclear] = [side("down"), side("up"), side("unclear")];
  const count = (n: number, what: string) => (n ? `${n} ${n === 1 ? "story" : "stories"} ${what}` : "");
  return (
    <span className="relative grid grid-cols-2 self-stretch">
      <span className="sr-only">{[count(down.length, "pushing down"), count(up.length, "pushing up"), count(unclear.length, "unclear")].filter(Boolean).join(", ") || "no stories"}</span>
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-thread" />
      {unclear.length > 0 && (
        <span aria-hidden className={`absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-2 bg-cloth ${unclear.some((d) => d.high) ? "size-4 border-turmeric" : "size-3 border-white"}`} />
      )}
      <span aria-hidden className="contents">
        <Side dots={down} className="flex-row-reverse" />
        <Side dots={up} />
      </span>
    </span>
  );
}

export const threadGrid = "grid grid-cols-[7rem_minmax(0,1fr)_5.25rem] gap-x-2";

export function GroupRow({ group, dots }: { group: GroupTotal; dots: Dot[] }) {
  const n = group.items.length;
  return (
    <li>
      <Link href={`/holdings#${groupSlug(group.name)}`} className={`${threadGrid} min-h-14 items-center rounded-lg px-3 hover:bg-cloth-deep`}>
        <span className="min-w-0 py-2 leading-tight">
          <span className="block font-semibold break-words">{group.name}</span>
          <span className="text-sm text-on-cloth">
            {n} {n === 1 ? "share" : "shares"}
          </span>
        </span>
        <Thread dots={dots} />
        <span className="text-right leading-tight tabular-nums">
          <span className="block font-semibold">{group.week_pct === null ? "–" : percent(group.week_pct)}</span>
          <span className="text-sm text-on-cloth">{nairaShort(group.value)}</span>
        </span>
      </Link>
    </li>
  );
}
