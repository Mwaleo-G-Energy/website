import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CategoryCarousel from "@/components/CategoryCarousel";

const categories = [
  { slug: "off-grid-inverters", name: "Off-grid inverters", description: "Inverter chargers for solar and backup power." },
  { slug: "lithium-batteries", name: "Lithium batteries", description: "Battery storage for compatible solar systems." },
  { slug: "solar-kits", name: "Solar kits", description: "Matched equipment for a complete off-grid system." },
  { slug: "lead-acid-batteries", name: "Lead-acid batteries", description: "12V batteries for backup and off-grid systems." },
  { slug: "solar-panels", name: "Solar panels", description: "Solar modules for home and business power systems." },
] as const;

describe("homepage category carousel", () => {
  it("selects categories inside the homepage with side navigation and swipeable slides", () => {
    const html = renderToStaticMarkup(<CategoryCarousel categories={categories} />);
    expect(html).toContain('role="region" aria-roledescription="carousel" aria-label="Shop by category"');
    expect(html).toContain('aria-label="Previous categories"');
    expect(html).toContain('aria-label="Next categories"');
    expect(html.match(/data-category-slide/g)).toHaveLength(6);
    expect(html).toContain('href="/?cat=lead-acid-batteries"');
    expect(html).toContain('href="/?cat=solar-panels"');
    expect(html).toContain('href="/"');
    expect(html).toContain("All categories");
    expect(html).not.toContain('href="/shop/');
  });

  it("retains price and sort choices when selecting a category", () => {
    const html = renderToStaticMarkup(<CategoryCarousel categories={categories} homeQuery="min=30000&sort=asc+price&page=2" />);
    expect(html).toContain('href="/?min=30000&amp;sort=asc+price&amp;cat=solar-kits"');
    expect(html).toContain('href="/?min=30000&amp;sort=asc+price"');
    expect(html).not.toContain("page=2");
  });

  it("marks the selected category card and lets All categories reset only the category", () => {
    const html = renderToStaticMarkup(<CategoryCarousel categories={categories} activeSlug="solar-kits" homeQuery="cat=solar-kits&min=30000&sort=asc+price" />);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/\?cat=solar-kits/);
    expect(html).toContain('href="/?min=30000&amp;sort=asc+price"');
  });
});
