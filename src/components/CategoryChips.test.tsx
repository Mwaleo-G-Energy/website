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
  it("keeps homepage categories on the homepage and preserves price and sort choices", () => {
    const out = renderToStaticMarkup(<CategoryChips chips={chips} activeSlug="solar-panels" homeQuery="cat=solar-panels&min=30000&sort=asc+price&page=2" />);
    expect(out).toContain("All categories");
    expect(out).toContain('href="/?min=30000&amp;sort=asc+price"');
    expect(out).toContain('href="/?cat=gel-batteries&amp;min=30000&amp;sort=asc+price"');
    expect(out).not.toContain('href="/shop');
    expect(out).not.toContain("page=2");
  });

  it("sizes homepage pills for touch and keeps them clear of the filter button beside them", () => {
    const out = renderToStaticMarkup(<CategoryChips chips={chips} activeSlug="" homeQuery="" />);
    const nav = out.match(/<nav [^>]*>/)?.[0] ?? "";
    expect(nav).toContain("-ml-4");
    expect(nav).not.toContain("-mx-4");
    expect(nav).toContain("mask-image:linear-gradient(to_right");
    expect(nav).toContain("overflow-x-auto");
    expect(out.match(/min-h-10/g)).toHaveLength(3);
  });

  it("wraps homepage pills onto full rows on larger screens, with no fade or bleed", () => {
    const nav = renderToStaticMarkup(<CategoryChips chips={chips} activeSlug="" homeQuery="" />).match(/<nav [^>]*>/)?.[0] ?? "";
    expect(nav).toContain("md:flex-wrap");
    expect(nav).toContain("md:overflow-visible");
    expect(nav).toContain("md:ml-0");
    expect(nav).toContain("md:[mask-image:none]");
  });

  it("colours homepage pills like the product option choices, in both themes", () => {
    const out = renderToStaticMarkup(<CategoryChips chips={chips} activeSlug="gel-batteries" homeQuery="" />);
    const active = out.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0] ?? "";
    const idle = out.match(/<a [^>]*href="\/\?cat=solar-panels"[^>]*>/)?.[0] ?? "";
    expect(active).toContain("bg-[var(--choice-on-bg)]");
    expect(active).toContain("text-[var(--choice-on-text)]");
    expect(idle).toContain("bg-[var(--choice-bg)]");
    expect(idle).toContain("text-[var(--choice-text)]");
    expect(out).toContain("focus-visible:outline-brand-gold");
    expect(out).not.toMatch(/bg-black|pink|rose|fuchsia/);
  });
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
