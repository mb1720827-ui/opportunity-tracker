// Headlines from RSS 2.0 and RSS 1.0 feeds (titles, summaries and links only; articles are never scraped).
export interface Headline {
  title: string;
  url: string;
  source: string;
  snippet: string;
  published_at: string | null;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };

function decode(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return NAMED[name.toLowerCase()] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Plain text of an element. Feeds often escape HTML inside XML, so entities are decoded before and after tags go. */
function plain(xml: string): string {
  const raw = decode(xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
  return decode(raw.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function field(item: string, name: string): string {
  return plain(item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "");
}

export function parseFeed(xml: string, feedName: string): Headline[] {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).flatMap((item) => {
    const outlet = field(item, "source"); // only Google News has this
    const url = field(item, "link");
    let title = field(item, "title");
    if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -outlet.length - 3);
    if (!title || !/^https?:\/\//i.test(url)) return [];
    const date = new Date(field(item, "pubDate") || field(item, "dc:date"));
    return {
      title: title.slice(0, 300),
      url,
      source: outlet || feedName,
      snippet: outlet ? "" : field(item, "description").slice(0, 240),
      published_at: Number.isNaN(date.getTime()) ? null : date.toISOString(),
    };
  });
}
