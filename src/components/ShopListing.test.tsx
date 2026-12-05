import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const products = vi.hoisted(() => vi.fn());
const categoryProps = vi.hoisted(() => vi.fn());
const carouselProps = vi.hoisted(() => vi.fn());
const placeKeeper = vi.hoisted(() => vi.fn());
const counts = vi.hoisted(() => vi.fn(async (): Promise<Map<string, number> | null> => null));
const sections = vi.hoisted(() => vi.fn());
vi.mock("@/components/CatalogueSections", () => ({ default: (props: unknown) => { sections(props); return <div>Category sections</div>; } }));
vi.mock("@/components/ProductList", () => ({ default: (props: unknown) => { products(props); return <div>Product grid</div>; } }));
vi.mock("@/components/Filter", () => ({ default: ({ leading }: { leading?: React.ReactNode }) => <div>Price and sort controls{leading}</div> }));
vi.mock("@/components/ShopPlaceKeeper", () => ({ default: (props: unknown) => { placeKeeper(props); return <i data-place-keeper />; } }));
vi.mock("@/components/CategoryChips", () => ({ default: (props: unknown) => { categoryProps(props); return <nav>Category links</nav>; } }));
vi.mock("@/components/CategoryCarousel", () => ({ default: (props: unknown) => { carouselProps(props); return <div>Category cards</div>; } }));
vi.mock("@/lib/wixClientServer", () => ({ wixClientServer: async () => ({ fetchWithAuth: vi.fn() }) }));
vi.mock("@/lib/storeProducts", () => ({ getPriceBounds: async () => undefined, getCategoryCounts: () => counts(), categoryHasProducts: async () => true }));
import ShopListing from "./ShopListing";

const searchParams = { min: "100", sort: "asc price", page: "2" };

describe("embedded shop listing", () => {
  it("uses a section heading and passes filter and pagination choices to the grid", async () => {
    const html = renderToStaticMarkup(await ShopListing({ category: null, categories: [], searchParams, embedded: true }));
    expect(html).toMatch(/<h2[^>]*>Solar equipment<\/h2>/);
    expect(html).not.toContain("BreadcrumbList");
    expect(html).toContain("Price and sort controls");
    expect(html).toContain("text-3xl md:text-5xl");
    expect(carouselProps).toHaveBeenLastCalledWith(expect.objectContaining({ activeSlug: "", homeQuery: "min=100&page=2&sort=asc+price" }));
    expect(html).toContain('<div class="hidden md:block"><div>Category cards</div></div>');
    expect(html).toContain("Price and sort controls<nav>Category links</nav>");
    expect(html.match(/Category links/g)).toHaveLength(1);
    expect(categoryProps).toHaveBeenLastCalledWith(expect.objectContaining({ activeSlug: "", homeQuery: "min=100&page=2&sort=asc+price" }));
    expect(html.match(/<h2/g)).toHaveLength(1);
    expect(products).toHaveBeenLastCalledWith(expect.objectContaining({ searchParams }));
    expect(placeKeeper).toHaveBeenLastCalledWith({ href: "/?min=100&page=2&sort=asc+price" });
  });

  it("puts off-grid inverters first and offers a full-shop action after all homepage product sections", async () => {
    const page = (id: string, name: string, slug: string) => ({ id, name, slug, description: "", seoTitle: null, seoDescription: null });
    const offGrid = page("o", "Off-grid inverters", "off-grid-inverters-1");
    const kits = page("k", "Solar kits", "solar-kits");
    const html = renderToStaticMarkup(await ShopListing({ category: null, categories: [kits, offGrid], searchParams: { sort: "asc price" }, embedded: true }));
    expect(sections).toHaveBeenLastCalledWith({ categories: [offGrid, kits], searchParams: { sort: "asc price" } });
    expect(html).toContain('href="/shop"');
    expect(html).toContain("View all products");
    expect(html.indexOf("Category sections")).toBeLessThan(html.indexOf("View all products"));
    expect(html.match(/>View all products/g)).toHaveLength(1);
    expect(carouselProps).toHaveBeenLastCalledWith(expect.objectContaining({ homeQuery: "sort=asc+price", categories: [
      expect.objectContaining({ name: "Off-grid inverters", slug: "off-grid-inverters-1" }),
      expect.objectContaining({ name: "Solar kits", slug: "solar-kits" }),
    ] }));
  });

  it("shows only the selected homepage category without losing the homepage return address", async () => {
    const category = { id: "o", name: "Off-grid inverters", slug: "off-grid-inverters-1", description: "", seoTitle: null, seoDescription: null };
    const query = { cat: category.slug, min: "30000" };
    renderToStaticMarkup(await ShopListing({ category, categories: [category], searchParams: query, embedded: true }));
    expect(sections).toHaveBeenLastCalledWith({ categories: [category], searchParams: query });
    expect(placeKeeper).toHaveBeenLastCalledWith({ href: "/?cat=off-grid-inverters-1&min=30000" });
    expect(carouselProps).toHaveBeenLastCalledWith(expect.objectContaining({ activeSlug: category.slug }));
    expect(categoryProps).toHaveBeenLastCalledWith(expect.objectContaining({ activeSlug: category.slug, homeQuery: "cat=off-grid-inverters-1&min=30000" }));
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
    expect(html).not.toContain("View all products");
    expect(html).toContain("Category links");
    expect(html).not.toContain("Category cards");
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

