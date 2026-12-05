import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProductCardView from "@/components/ProductCard";
import type { ProductCard } from "@/lib/storeProducts";

const card = (extra: Partial<ProductCard> = {}): ProductCard => ({
  id: "1",
  slug: "felicity-ivem6048-ii",
  name: "Felicity IVEM6048-II 6 kW Off-Grid Inverter for Home Backup",
  imageUrl: "https://img/a.jpg",
  hoverImageUrl: "https://img/b.jpg",
  priceLabel: "KES 3,500",
  compareAtLabel: null,
  discountPercent: null,
  stockStatus: "unknown",
  ...extra,
});

const render = (c: ProductCard) => renderToStaticMarkup(<ProductCardView product={c} />);

describe("ProductCardView", () => {
  it("shows the sizes it is given between the name and the price, and none by default", () => {
    const html = renderToStaticMarkup(<ProductCardView product={card()} specs={["6 kW", "48 V"]} />);
    const specs = html.match(/<p data-specs[^>]*>[\s\S]*?<\/p>/)?.[0] ?? "";
    expect(specs).toContain(">6 kW<");
    expect(specs).toContain(">48 V<");
    expect(html.indexOf("data-specs")).toBeGreaterThan(html.indexOf("</h3>"));
    expect(html.indexOf("data-specs")).toBeLessThan(html.indexOf("data-price"));
    expect(render(card())).not.toContain("data-specs");
  });
  it("can nest the product name below a homepage category heading", () => {
    const html = renderToStaticMarkup(<ProductCardView product={card()} headingLevel="h4" />);
    expect(html).toContain("<h4");
    expect(html).not.toContain("<h3");
  });
  it("marks its link, so the shop can remember where the shopper was when they opened the product", () => {
    expect(render(card()).match(/<a [^>]*href="\/felicity-ivem6048-ii"[^>]*>/)?.[0]).toContain("data-product-link");
  });

  it("links the whole card to the product page", () => {
    expect(render(card())).toContain('href="/felicity-ivem6048-ii"');
  });

  it("sizes the name box to exactly two lines at any font size, so no sliver of a third line shows", () => {
    const nameTag = render(card()).match(/<h3[^>]*>/)?.[0] ?? "";
    expect(nameTag).toContain("min-h-[2.75em]");
    expect(nameTag).not.toMatch(/min-h-\[[\d.]+rem\]/);
    expect(nameTag).toContain("leading-snug");
  });

  it("shows the name over at most two lines and the price on a line of its own", () => {
    const html = render(card());
    const nameTag = html.match(/<h3[^>]*>/)?.[0] ?? "";
    expect(nameTag).toContain("line-clamp-2");
    const priceTag = html.match(/<p[^>]*data-price[^>]*>/)?.[0] ?? "";
    expect(priceTag).not.toBe("");
    expect(html.indexOf("<h3")).toBeLessThan(html.indexOf("data-price"));
  });

  it("shows no sale marks on a product that is not on sale", () => {
    const html = render(card());
    expect(html).not.toMatch(/<s[\s>]/);
    expect(html).not.toContain("Sale");
  });

  it("shows the Wix stock status or asks the shopper to check when it is unknown", () => {
    expect(render(card({ stockStatus: "in_stock" }))).toContain("In stock");
    expect(render(card({ stockStatus: "out_of_stock" }))).toContain("Out of stock");
    expect(render(card({ stockStatus: "partially_out_of_stock" }))).toContain("Some options out of stock");
    expect(render(card({ stockStatus: "preorder_available" }))).toContain("Available for preorder");
    expect(render(card({ stockStatus: "some_preorder" }))).toContain("Some options available for preorder");
    expect(render(card({ stockStatus: "in_stock_and_preorder" }))).toContain("In stock or available for preorder");
    expect(render(card())).toContain("Check availability");
  });

  it("shows the old price struck through, the new price, and the percent off when on sale", () => {
    const html = render(card({ compareAtLabel: "KES 4,375", discountPercent: 20 }));
    expect(html).toMatch(/<s[^>]*>KES 4,375<\/s>/);
    expect(html).toContain("KES 3,500");
    expect(html).toContain("Sale 20% off");
  });

  it("tells screen reader users what the struck-through price means", () => {
    const html = render(card({ compareAtLabel: "KES 4,375", discountPercent: 20 }));
    expect(html).toContain("Was KES 4,375");
    expect(html).toContain("Now KES 3,500");
  });

  it("has one full-width product link treatment, not a button nested inside the link", () => {
    const html = render(card());
    expect(html).not.toContain("<button");
    expect(html).toContain("View product");
    expect(html).toContain("border-brand-black");
    expect(html).toContain("w-full");
  });

  it("uses no pink", () => {
    expect(render(card({ compareAtLabel: "KES 4,375", discountPercent: 20 }))).not.toMatch(/pink|rose|red-/);
  });

  it("reveals the alternate photo with a vertical wipe only when it exists", () => {
    const first = (html: string) => html.match(/<img[^>]*>/)?.[0] ?? "";
    expect(first(render(card()))).toContain("clip-path:inset(0_0_100%_0)");
    expect(first(render(card({ hoverImageUrl: null })))).not.toContain("group-hover:[clip-path");
  });

  it("changes on hover only on devices that can hover, so a tap does not leave a card stuck", () => {
    const html = render(card());
    expect(html).not.toMatch(/(^|[\s"])group-hover:/);
    expect(html).toContain("group-hover:bg-brand-black");
  });

  it("keeps the button look out of the link's spoken name, since the card only opens the product page", () => {
    const html = render(card());
    expect(html).toMatch(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?View product/);
  });

  it("shows the second photo on hover only when there is one", () => {
    const second = encodeURIComponent("https://img/b.jpg");
    expect(render(card())).toContain(second);
    expect(render(card({ hoverImageUrl: null }))).not.toContain(second);
  });
});
