import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://wa.me/254717338060", PHONE_URL: "tel:+254717338060", SHOP_LOCALITY: "Nairobi CBD" }));

const listProducts = vi.hoisted(() => vi.fn());
vi.mock("@/lib/storeProducts", () => ({ listProducts }));
vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => ({
    fetchWithAuth: async () => new Response("{}"),
    collections: { queryCollections: () => ({ find: async () => ({ items: [] }) }) },
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/deals",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: () => {} }),
}));

import ProductList from "@/components/ProductList";
import { SITE_URL } from "@/lib/site";
import type { ProductCard } from "@/lib/storeProducts";

const card: ProductCard = {
    id: "1",
    slug: "a",
    name: "A",
    imageUrl: null,
    hoverImageUrl: null,
    priceLabel: "KES 1",
    compareAtLabel: null,
    discountPercent: null,
    stockStatus: "in_stock",
};
const render = async (props: Record<string, unknown>) =>
  renderToStaticMarkup(await ProductList({ categoryId: "", ...props }));

beforeEach(() => listProducts.mockReset());

describe("ProductList", () => {
  it("reuses a homepage selection without another store request or pagination links", async () => {
    const html = await render({ productsPage: { items: [card], page: 0, hasPrev: false, hasNext: true }, paginate: false });
    expect(html).toContain("WhatsApp quote");
    expect(html).toContain('href="/a"');
    expect(html).not.toContain(">Next<");
    expect(listProducts).not.toHaveBeenCalled();
  });
  it("asks for sale products only when told to", async () => {
    listProducts.mockResolvedValue({ items: [card], page: 0, hasPrev: false, hasNext: false });
    await render({ onSale: true });
    expect(listProducts).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ onSale: true }));
    await render({});
    expect(listProducts).toHaveBeenLastCalledWith(expect.any(Function), expect.objectContaining({ onSale: undefined }));
  });

  it("puts a product-specific WhatsApp quote link under each listing card", async () => {
    listProducts.mockResolvedValue({ items: [card], page: 0, hasPrev: false, hasNext: false });
    const html = await render({});
    expect(html).toContain('data-product-list-ready="ready"');
    expect(html).toContain("WhatsApp quote");
    expect(html).not.toContain("Get a WhatsApp quote");
    expect(html).toContain(encodeURIComponent(`${SITE_URL}/a`));
    expect(html).not.toContain("Call Mwaleo");
    expect(html).not.toContain("tel:");
  });

  it("shows the product stock status in the rendered listing card", async () => {
    listProducts.mockResolvedValue({ items: [card], page: 0, hasPrev: false, hasNext: false });
    expect(await render({})).toContain("In stock");
  });

  it("says so when the list is empty, using the page's own message when it has one", async () => {
    listProducts.mockResolvedValue({ items: [], page: 0, hasPrev: false, hasNext: false });
    const html = await render({});
    expect(html).toContain("No products found.");
    expect(html).toContain('data-product-list-ready="empty"');
    expect(await render({ emptyMessage: "No offers today." })).toContain("No offers today.");
  });

  it("keeps the Previous button when a filter leaves an empty page past the end, so the shopper can get back", async () => {
    listProducts.mockResolvedValue({ items: [], page: 2, hasPrev: true, hasNext: false });
    const html = await render({});
    expect(html).toContain("Previous");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Previous/);
  });
});
