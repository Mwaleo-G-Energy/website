import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const LONG = "Solar panels perfect for homes, shops and small business use";
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useDelivery", () => ({
  default: () => ({ enabled: false, areas: [], loaded: true, unavailable: false, choose: async () => {}, clear: async () => {} }),
}));
vi.mock("@/hooks/useCartStore", () => ({
  useCartStore: () => ({
    cart: {
      lineItems: [{ _id: "1", productName: { original: LONG }, quantity: 1, price: { amount: "300", formattedAmount: "Ksh300.00" }, availability: { status: "AVAILABLE" }, image: "wix:image://v1/abc~mv2.jpg/pens.jpg#originWidth=800&originHeight=800" }],
      subtotal: { formattedAmount: "KES 300" },
    },
    isLoading: false,
    removeItem: () => {},
    getCart: () => {},
  }),
}));

import CartPage from "@/app/cart/page";

const html = renderToStaticMarkup(<CartPage />);
const card = html.slice(html.indexOf("<h3") - 300, html.indexOf("Remove") + 20);

describe("Cart item with a long product name", () => {
  it("preserves the full product name for the order review", () => {
    expect(html).toContain(`<h3>${LONG}</h3>`);
    expect(new URL(html.match(/href="(https:\/\/wa.me[^\"]+)/)?.[1].replace(/&amp;/g, "&") ?? "").searchParams.get("text")).toContain(LONG);
  });

  it("puts the price on its own line under the name, so the name gets the full width", () => {
    const nameAt = card.indexOf("<h3");
    const priceAt = card.indexOf("Ksh300.00");
    expect(priceAt).toBeGreaterThan(nameAt);
    const row = card.slice(card.lastIndexOf("<div", nameAt), priceAt);
    expect(row).not.toMatch(/justify-between/);
  });

  it("identifies the displayed amount as the unit price", () => {
    expect(card).toMatch(/Ksh300\.00 <span>each<\/span>/);
    expect(html).not.toContain(">AVAILABLE<");
  });

  it("provides a bounded product image without repeating the product name for screen readers", () => {
    expect(html).toMatch(/<img[^>]*alt=""[^>]*width="80"[^>]*height="80"/);
  });

  it("names quantity and removal actions for the specific product", () => {
    expect(html).toContain(`aria-label="Quantity for ${LONG}"`);
    expect(html).toContain(`aria-label="Remove ${LONG}"`);
    expect(html).toContain(`aria-label="Decrease quantity for ${LONG}" disabled=""`);
  });
});
