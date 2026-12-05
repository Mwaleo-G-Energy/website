import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryPage } from "@/lib/categoryPages";

const search = vi.hoisted(() => vi.fn());
const grid = vi.hoisted(() => vi.fn());
vi.mock("@/lib/storeProducts", () => ({ listProducts: search }));
vi.mock("@/lib/wixClientServer", () => ({ wixClientServer: async () => ({ fetchWithAuth: vi.fn() }) }));
vi.mock("@/components/ProductList", () => ({ default: async (props: unknown) => { grid(props); return <div>Products</div>; } }));
import CatalogueSections from "./CatalogueSections";

const categories: CategoryPage[] = [
  { id: "o", name: "Off-grid inverters", slug: "off-grid-inverters-1", description: "", seoTitle: null, seoDescription: null },
  { id: "b", name: "Lithium batteries", slug: "lithium-batteries", description: "", seoTitle: null, seoDescription: null },
];
const page = (items: unknown[] = [{ id: "p" }]) => ({ items, page: 0, hasPrev: false, hasNext: true });
beforeEach(() => { search.mockReset().mockResolvedValue(page()); grid.mockClear(); });

describe("homepage category sections", () => {
  it("keeps category order, shows small selections and sends View more to the full filtered category", async () => {
    const html = renderToStaticMarkup(await CatalogueSections({ categories, searchParams: { cat: categories[0].slug, sort: "asc price", min: "30000", page: "2" } }));
    expect(html.indexOf("Off-grid inverters")).toBeLessThan(html.indexOf("Lithium batteries"));
    const headers = html.match(/<header[^>]*>[\s\S]*?<\/header>/g) ?? [];
    expect(headers).toHaveLength(2);
    expect(headers[0]).toContain('id="category-off-grid-inverters-1"');
    expect(headers[0]).toContain('aria-label="View more off-grid inverters"');
    expect(headers[0]).not.toContain("Products");
    expect(html).toContain('href="/shop/off-grid-inverters-1?min=30000&amp;sort=asc+price"');
    expect(html).not.toContain("page=2");
    expect(html).not.toContain("cat=");
    expect(search).toHaveBeenNthCalledWith(1, expect.any(Function), expect.objectContaining({ categoryId: "o", limit: 4, min: "30000", sort: "asc price" }));
    expect(grid).toHaveBeenCalledWith(expect.objectContaining({ productsPage: page(), paginate: false }));
  });

  it("omits sections with no matching products", async () => {
    search.mockResolvedValueOnce(page([]));
    const html = renderToStaticMarkup(await CatalogueSections({ categories, searchParams: { max: "20000" } }));
    expect(html).not.toContain("Off-grid inverters");
    expect(html).toContain("Lithium batteries");
  });

  it("explains when nothing matches rather than showing an empty catalogue", async () => {
    search.mockResolvedValue(page([]));
    const html = renderToStaticMarkup(await CatalogueSections({ categories, searchParams: { max: "1" } }));
    expect(html).toContain('role="status"');
    expect(html).toContain("No products match these filters");
    expect(grid).not.toHaveBeenCalled();
  });

  it("keeps other categories usable when one request fails", async () => {
    search.mockRejectedValueOnce(new Error("Store unavailable"));
    const html = renderToStaticMarkup(await CatalogueSections({ categories, searchParams: {} }));
    expect(html).toContain("We could not load these products");
    expect(html).toContain("Lithium batteries");
    expect(grid).toHaveBeenCalledOnce();
  });
});
