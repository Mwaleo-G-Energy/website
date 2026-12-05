import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { quantitiesIn, type SearchProduct } from "@/lib/productSearch";

const index = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/searchData", () => ({ getSearchIndex: index.get }));

import SearchPage, { generateMetadata } from "./page";

const product = (id: string, name: string): SearchProduct => ({
  id, slug: id, name, imageUrl: null, hoverImageUrl: null, priceLabel: "KES 1", compareAtLabel: null, discountPercent: null,
  stockStatus: "in_stock", categories: ["Off-grid inverters"], phases: [],
  facets: quantitiesIn(name).map(({ kind, min, max }) => ({ kind, min, max })), specs: [name.split(" ").slice(0, 2).join(" ")],
});
const shop = [product("four", "4 kW Off-Grid Inverter"), product("six", "6 kW Off-Grid Inverter"), product("panel", "580 W Solar Panel")];

const render = async (params: Record<string, string | string[]>) => renderToStaticMarkup(await SearchPage({ searchParams: Promise.resolve(params) }));

describe("the search results page", () => {
  it("is never indexed by search engines", async () => {
    const meta = await generateMetadata({ searchParams: Promise.resolve({ q: "6kw" }) });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.title).toBe("Search results for “6kw”");
    expect((await generateMetadata({ searchParams: Promise.resolve({}) })).title).toBe("Search products");
  });

  it("shows every match as a product card with its sizes, and a search form that works without scripts", async () => {
    index.get.mockResolvedValue(shop);
    const html = await render({ q: "6kw" });
    expect(html).toContain('data-search-state="results"');
    expect(html).toContain("Results for “6kw”");
    expect(html).toMatch(/<form action="\/search" role="search"/);
    expect(html).toContain('value="6kw"');
    expect(html).toContain('href="/six"');
    expect(html).toContain("data-specs");
  });

  it("puts the closest sizes under their own heading when an exact size exists", async () => {
    index.get.mockResolvedValue([...shop, product("eight", "8 kW Off-Grid Inverter")]);
    const html = await render({ q: "6kw inverter" });
    expect(html).toContain("Closest sizes</h2>");
    expect(html.indexOf('href="/six"')).toBeLessThan(html.indexOf("Closest sizes"));
  });

  it("explains when it settled for the closest size, and offers WhatsApp", async () => {
    index.get.mockResolvedValue(shop);
    const html = await render({ q: "5kw inverter" });
    expect(html).toContain("No 5 kW match. Showing the closest sizes: 4 kW and 6 kW.");
    expect(html).toContain("data-search-whatsapp");
  });

  it("offers WhatsApp and suggestions when nothing matches", async () => {
    index.get.mockResolvedValue(shop);
    const html = await render({ q: "fridge" });
    expect(html).toContain('data-search-state="empty"');
    expect(html).toContain("data-search-whatsapp");
    expect(html).toContain('aria-label="Suggested searches"');
  });

  it("offers suggestions before anything is searched, using the first value of a repeated query", async () => {
    index.get.mockResolvedValue(shop);
    expect(await render({})).toContain('data-search-state="start"');
    expect(await render({ q: ["6kw", "8kw"] })).toContain("Results for “6kw”");
  });

  it("says so when the products cannot be loaded", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    index.get.mockRejectedValueOnce(new Error("down"));
    expect(await render({ q: "6kw" })).toContain('data-search-state="error"');
    error.mockRestore();
  });
});
