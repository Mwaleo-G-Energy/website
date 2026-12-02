import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const products = vi.hoisted(() => vi.fn());
const categoryProps = vi.hoisted(() => vi.fn());
const placeKeeper = vi.hoisted(() => vi.fn());
const counts = vi.hoisted(() => vi.fn(async (): Promise<Map<string, number> | null> => null));
vi.mock("@/components/ProductList", () => ({ default: (props: unknown) => { products(props); return <div>Product grid</div>; } }));
vi.mock("@/components/Filter", () => ({ default: () => <div>Price and sort controls</div> }));
vi.mock("@/components/ShopPlaceKeeper", () => ({ default: (props: unknown) => { placeKeeper(props); return <i data-place-keeper />; } }));
vi.mock("@/components/CategoryChips", () => ({ default: (props: unknown) => { categoryProps(props); return <nav>Category links</nav>; } }));
vi.mock("@/lib/wixClientServer", () => ({ wixClientServer: async () => ({ fetchWithAuth: vi.fn() }) }));
vi.mock("@/lib/storeProducts", () => ({ getPriceBounds: async () => undefined, getCategoryCounts: () => counts(), categoryHasProducts: async () => true }));
import ShopListing from "./ShopListing";

const searchParams = { min: "100", sort: "asc price", page: "2" };

describe("embedded shop listing", () => {
  it("uses a section heading and passes filter and pagination choices to the grid", async () => {
    const html = renderToStaticMarkup(await ShopListing({ category: null, categories: [], searchParams, embedded: true }));
    expect(html).toMatch(/<h2[^>]*>Shop all products<\/h2>/);
    expect(html).not.toContain("BreadcrumbList");
    expect(html).toContain("Price and sort controls");
    expect(html).toContain("text-3xl md:text-5xl");
    expect(categoryProps).toHaveBeenLastCalledWith(expect.objectContaining({ compact: true }));
    expect(products).toHaveBeenLastCalledWith(expect.objectContaining({ searchParams }));
    expect(placeKeeper).toHaveBeenLastCalledWith({ href: "/?min=100&page=2&sort=asc+price" });
  });

  it("remembers where the shopper was when they open a product, on the shop, a category and the home page", async () => {
    for (const embedded of [true, false]) {
      const html = renderToStaticMarkup(await ShopListing({ category: null, categories: [], searchParams: {}, embedded }));
      expect(html).toContain("data-place-keeper");
    }
  });

  it("keeps the page heading and breadcrumb for existing shop callers", async () => {
    const html = renderToStaticMarkup(await ShopListing({ category: null, categories: [], searchParams: {} }));
    expect(html).toMatch(/<h1[^>]*>Shop all products<\/h1>/);
    expect(html).toContain("BreadcrumbList");
  });

  it("leaves a category with no products out of the tabs, and keeps the one being viewed", async () => {
    const page = (id: string, name: string, slug: string) => ({ id, name, slug, description: "", seoTitle: null, seoDescription: null });
    const categories = [page("a", "Solar panels", "solar-panels"), page("b", "Gel batteries", "gel-batteries"), page("c", "Solar kits", "solar-kits")];
    counts.mockResolvedValueOnce(new Map([["a", 4]]));
    renderToStaticMarkup(await ShopListing({ category: null, categories, searchParams: {} }));
    expect(categoryProps).toHaveBeenLastCalledWith(expect.objectContaining({ chips: [{ name: "Solar panels", slug: "solar-panels" }] }));

    counts.mockResolvedValueOnce(new Map([["a", 4]]));
    renderToStaticMarkup(await ShopListing({ category: categories[2], categories, searchParams: {} }));
    expect(categoryProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ chips: [{ name: "Solar panels", slug: "solar-panels" }, { name: "Solar kits", slug: "solar-kits" }] })
    );
  });

  it("shows every category when the store cannot give the counts", async () => {
    const page = (id: string, name: string, slug: string) => ({ id, name, slug, description: "", seoTitle: null, seoDescription: null });
    renderToStaticMarkup(await ShopListing({ category: null, categories: [page("a", "Solar panels", "solar-panels"), page("b", "Gel batteries", "gel-batteries")], searchParams: {} }));
    expect(categoryProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ chips: [{ name: "Gel batteries", slug: "gel-batteries" }, { name: "Solar panels", slug: "solar-panels" }] })
    );
  });
});

