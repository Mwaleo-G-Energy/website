import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useDelivery", () => ({
  default: () => ({ enabled: false, areas: [], loaded: true, unavailable: false, choose: async () => {}, clear: async () => {} }),
}));
vi.mock("@/hooks/useCartStore", () => ({
  useCartStore: () => ({
    cart: { lineItems: [{ _id: "1", productName: { original: "Inverter" }, quantity: 1, price: { amount: "100" } }], subtotal: { formattedAmount: "KES 100" } },
    isLoading: false,
    removeItem: () => {},
    getCart: () => {},
  }),
}));

import CartPage from "@/app/cart/page";

const html = renderToStaticMarkup(<CartPage />);

describe("Cart page header on a phone", () => {
  it("names the order review as the main task", () => {
    expect(html).toContain("<h1>Review your order</h1>");
  });

  it("keeps a route back to shopping before the main heading", () => {
    expect(html).toMatch(/href="\/shop">[\s\S]*?Continue shopping<\/a>/);
    expect(html.indexOf("Continue shopping")).toBeLessThan(html.indexOf("<h1"));
  });

  it("explains that stock, delivery and payment are confirmed on WhatsApp", () => {
    expect(html).toContain("continue on WhatsApp to confirm stock, delivery and payment.");
    expect(html).not.toContain("Proceed to Checkout");
  });
});
