import { expect, it } from "vitest";
import { parseFeed } from "./rss";

it("reads RSS 2.0 with CDATA, entities and HTML in the description", () => {
  const [h] = parseFeed(
    `<rss><channel><title>Feed</title><item><title><![CDATA[CBN holds rate at 27% &amp; naira steadies]]></title>
     <link>https://businessday.ng/a</link><pubDate>Sat, 19 Dec 2026 21:01:11 +0000</pubDate>
     <description><![CDATA[<p>The Central Bank&#8217;s  committee</p><img src="x">]]></description></item></channel></rss>`,
    "BusinessDay",
  );
  expect(h).toEqual({
    title: "CBN holds rate at 27% & naira steadies",
    url: "https://businessday.ng/a",
    source: "BusinessDay",
    snippet: "The Central Bank’s committee",
    published_at: "2026-12-19T21:01:11.000Z",
  });
});

it("takes the outlet from Google News, drops it from the title, and ignores its link-list description", () => {
  const [h] = parseFeed(
    `<item><title>Dangote Cement profit rises - Proshare</title><link>https://news.google.com/rss/articles/x?oc=5</link>
     <pubDate>Sat, 19 Dec 2026 09:13:56 GMT</pubDate><description>&lt;a href="https://x"&gt;Dangote Cement profit rises&lt;/a&gt;&amp;nbsp;Proshare</description>
     <source url="https://proshare.co">Proshare</source></item>`,
    "Google News",
  );
  expect(h).toMatchObject({ title: "Dangote Cement profit rises", source: "Proshare", snippet: "" });
});

it("reads RSS 1.0 (Nikkei) without a date, and skips items with no title or a non-web link", () => {
  const items = parseFeed(
    `<rdf:RDF><item rdf:about="https://asia.nikkei.com/a"><title>Oil jumps</title><link>https://asia.nikkei.com/a</link></item>
     <item><title></title><link>https://a.b/c</link></item><item><title>Bad</title><link>javascript:alert(1)</link></item></rdf:RDF>`,
    "Nikkei Asia",
  );
  expect(items).toHaveLength(1);
  expect(items[0].published_at).toBeNull();
});

it("survives broken entities and dates", () => {
  const [h] = parseFeed(`<item><title>A &#x110000; b &bogus; c</title><link>https://a.b/c</link><pubDate>soon</pubDate></item>`, "S");
  expect(h.title).toContain("&bogus;");
  expect(h.published_at).toBeNull();
});
