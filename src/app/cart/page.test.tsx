import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  cart: {} as Record<string, unknown>,
  delivery: { enabled: false, areas: [] as unknown[], loaded: true, unavailable: false } as { enabled: boolean; areas: unknown[]; loaded: boolean; unavailable: boolean },
}));

vi.mock("@/hooks/useCartStore", () => ({
  useCartStore: () => ({ cart: store.cart, isLoading: false, removeItem: () => {}, getCart: () => {} }),
}));
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useDelivery", () => ({
  default: () => ({ ...store.delivery, choose: async () => {}, clear: async () => {} }),
}));

import CartPage from "@/app/cart/page";
import { areasFromRates } from "@/lib/delivery";

const product = { _id: "p1", productName: { original: "Felicity IVEM6048-II" }, price: { amount: "3500", formattedAmount: "KES 3,500" }, quantity: 1 };
const delivery = { _id: "d1", customLineItem: true, productName: { original: "Delivery: Gigiri, Limuru Road" }, price: { amount: "450", formattedAmount: "KES 450" }, quantity: 1 };
const areas = areasFromRates([{ id: "r1", places: "GIGIRI", road: "Limuru Road", price: 450 }]);

const render = () => renderToStaticMarkup(<CartPage />);

beforeEach(() => {
  store.cart = { lineItems: [product], subtotal: { amount: "3500", formattedAmount: "KES 3,500" } };
  store.delivery = { enabled: false, areas: [], loaded: true, unavailable: false };
});

describe("Cart page when delivery fees are off", () => {
  it("offers a WhatsApp quote and keeps Wix checkout off by default", () => {
    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).not.toContain("Proceed to Checkout");
    expect(html).toContain("Request a quote on WhatsApp");
    expect(html).toContain("wa.me/254717338060");
    expect(html).toContain("Confirm with your quote");
  });

});

describe("Cart page when delivery fees are on", () => {
  beforeEach(() => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: false };
  });

  it("offers a quote without requiring a delivery area", () => {
    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).toContain("Request a quote on WhatsApp");
    expect(html).toContain("Confirm with your quote");
  });

  it("keeps quote requests available while delivery settings are loading", () => {
    store.delivery = { enabled: false, areas: [], loaded: false, unavailable: false };
    expect(render()).toContain("Request a quote on WhatsApp");
  });

  it("lets the shopper request a quote, with a plain notice, when the fee could not be added", () => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: true };
    const html = render();
    expect(html).toContain("Request a quote on WhatsApp");
    expect(html).toMatch(/could not add the delivery fee/i);
    expect(html).toContain("WhatsApp");
  });

  it("shows a saved delivery fee and leaves the remaining delivery details to the quote", () => {
    store.cart = {
      lineItems: [product, delivery],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render();
    expect(html).toMatch(/Delivery<\/span><span[^>]*>KES 450/);
    expect(html).toMatch(/Subtotal \(1 item\)/);
    expect(html).toContain("KES 3,500");
    expect(html).toContain("KES 3,950");
    expect(html).toContain("Request a quote on WhatsApp");
  });

  it("lets the shopper request a quote when a saved delivery area has retired", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    store.delivery.areas = areasFromRates([{ id: "r2", places: "RUNDA", road: "", price: 600 }]);

    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).toContain("Request a quote on WhatsApp");
  });

  it("lists only products as cart items, with no Remove button on the delivery fee", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    const html = render();
    expect((html.match(/>Remove</g) ?? []).length).toBe(1);
    expect((html.match(/Qty:/g) ?? []).length).toBe(1);
  });

  it("lists a catalogue product whose name starts with the delivery prefix", () => {
    const namedProduct = { ...product, productName: { original: "Delivery: Portable inverter" }, catalogReference: { catalogItemId: "product" } };
    store.cart = { lineItems: [namedProduct], subtotal: { amount: "3500", formattedAmount: "KES 3,500" } };
    const html = render();
    expect(html).toContain("Delivery: Portable inverter");
    expect(html).toContain("Remove");
    expect(html).toContain("Request a quote on WhatsApp");
  });

  it("no longer says shipping is calculated at checkout, since the fee is already in the total", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    expect(render()).not.toMatch(/Shipping<\/span><span[^>]*>Calculated at checkout/);
  });

  it("treats a cart with only a delivery fee as empty", () => {
    store.cart = { lineItems: [delivery], subtotal: { amount: "450", formattedAmount: "KES 450" } };
    expect(render()).toContain("Your cart is empty");
  });

  it("gives an empty cart a main heading, so the page has one, and a hint that can be read against the white page", () => {
    store.cart = { lineItems: [], subtotal: { amount: "0", formattedAmount: "KES 0" } };
    const html = render();
    expect(html).toMatch(/<h1[^>]*>Your cart is empty<\/h1>/);
    const hint = html.match(/<p class="([^"]*)">Add some products and come back!<\/p>/)?.[1] ?? "";
    expect(hint).not.toContain("text-gray-400");
    expect(hint).toContain("text-gray-600");
  });

  it("uses the shared price and delivery verification on the cart page and in the pop-up", () => {
    for (const path of ["src/app/cart/page.tsx", "src/components/CartModal.tsx"]) {
      expect(readFileSync(path, "utf8")).toMatch(/await createPricedCheckout\([\s\S]+?loadDeliveryOptions\(fetch, true\)/);
    }
  });

  it("returns visitors from Wix checkout to the public www address in both cart entry points", () => {
    for (const path of ["src/app/cart/page.tsx", "src/components/CartModal.tsx"]) {
      const source = readFileSync(path, "utf8");
      expect(source).toContain("postFlowUrl: SITE_URL");
      expect(source).toContain("thankYouPageUrl: `${SITE_URL}/success`");
      expect(source).not.toContain("WIX_CHECKOUT_RETURN_ORIGIN");
    }
  });
});

it("keeps a saved quote-only item removable and blocks checkout", () => {
  store.cart = { lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }] };
  const html = render();
  expect(html).toContain("Price on request");
  expect(html).not.toContain("Proceed to Checkout");
  expect(html).toContain("Request a quote on WhatsApp");
  expect(html).toContain("Remove");
});
