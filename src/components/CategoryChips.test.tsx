import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CategoryChips from "@/components/CategoryChips";

const chips = [
  { name: "Solar panels", slug: "solar-panels" },
  { name: "Gel batteries", slug: "gel-batteries" },
];
const html = (activeSlug: string | null) => renderToStaticMarkup(<CategoryChips chips={chips} activeSlug={activeSlug} />);
const compactHtml = renderToStaticMarkup(<CategoryChips chips={chips} activeSlug="" compact />);

describe("CategoryChips", () => {
  it("starts with All products, then one pill for each category, as links to the shop", () => {
    const out = html("");
    expect(out.indexOf(">All products<")).toBeLessThan(out.indexOf(">Solar panels<"));
    expect(out).toContain('href="/shop"');
    expect(out).toContain('href="/shop/solar-panels"');
    expect(out).toContain('href="/shop/gel-batteries"');
  });

  it("marks exactly one pill as the page being viewed", () => {
    expect(html("gel-batteries").match(/aria-current="page"/g)).toHaveLength(1);
    expect(html("").match(/aria-current="page"/g)).toHaveLength(1);
    const tag = html("gel-batteries").match(/<a [^>]*href="\/shop\/gel-batteries"[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('aria-current="page"');
  });

  it("marks no pill at all when the page shows a search", () => {
    expect(html(null)).not.toContain("aria-current");
  });

  it("is positioned, so the sliding maths measures from the strip and not from the page", () => {
    expect(html("").match(/<nav [^>]*>/)?.[0]).toContain("relative");
  });

  it("is a labelled navigation that scrolls sideways on a phone and wraps on large screens", () => {
    const nav = html("").match(/<nav [^>]*>/)?.[0] ?? "";
    expect(nav).toContain('aria-label="Categories"');
    expect(nav).toContain("overflow-x-auto");
    expect(nav).toContain("md:flex-wrap");
  });

  it("uses the shop's navy and gold, with no black or pink", () => {
    const out = html("gel-batteries");
    expect(out).not.toMatch(/bg-black|pink|rose|fuchsia/);
    expect(out).toContain("bg-brand-navy");
  });

  it("offers smaller category pills when embedded in the homepage catalogue", () => {
    expect(compactHtml).toContain("px-3 py-1.5 text-xs md:px-5 md:py-2 md:text-sm");
  });
});
