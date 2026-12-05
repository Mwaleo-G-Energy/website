import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AskOnWhatsApp, SearchNotes, SearchResultRow, SpecChips } from "@/components/SearchResults";
import type { SearchProduct } from "@/lib/productSearch";

const product: SearchProduct = {
  id: "1", slug: "ivem6048-ii", name: "6 kW Off-Grid Inverter (IVEM6048-II)", imageUrl: "https://static.wixstatic.com/a.png", hoverImageUrl: null,
  priceLabel: "KES 55,000", compareAtLabel: null, discountPercent: null, stockStatus: "in_stock", categories: [], phases: [], facets: [], specs: ["6 kW", "48 V"],
};

describe("SearchResultRow", () => {
  it("links the whole row to the product, with its name, sizes, price and stock", () => {
    const html = renderToStaticMarkup(<SearchResultRow product={product} />);
    expect(html.match(/<a [^>]*>/)?.[0]).toContain('href="/ivem6048-ii"');
    expect(html).toContain("data-search-result");
    for (const text of ["6 kW Off-Grid Inverter (IVEM6048-II)", ">6 kW<", ">48 V<", "KES 55,000", "In stock"]) expect(html).toContain(text);
  });

  it("shows a placeholder picture when the product has none", () => {
    expect(renderToStaticMarkup(<SearchResultRow product={{ ...product, imageUrl: null }} />)).toContain("product.png");
  });
});

describe("SpecChips and SearchNotes", () => {
  it("show nothing when there is nothing to say", () => {
    expect(renderToStaticMarkup(<SpecChips specs={[]} />)).toBe("");
    expect(renderToStaticMarkup(<SearchNotes notes={[]} />)).toBe("");
  });

  it("announces notes to screen readers", () => {
    const html = renderToStaticMarkup(<SearchNotes notes={["No 5 kW match."]} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("No 5 kW match.");
  });
});

describe("AskOnWhatsApp", () => {
  it("opens the shop's chat in a new tab with the search in the message", () => {
    const html = renderToStaticMarkup(<AskOnWhatsApp query="5kw inverter" />);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toMatch(/href="https:\/\/wa\.me\/\d+\?text=[^"]*5kw%20inverter/);
    expect(html).toContain("Ask us on WhatsApp");
  });
});
