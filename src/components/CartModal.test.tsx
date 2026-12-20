import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cart: {} as Record<string, unknown>,
  error: null as string | null,
  delivery: { enabled: false, loaded: true, unavailable: false, areas: [] as unknown[] } as { enabled: boolean; loaded: boolean; unavailable: boolean; areas?: unknown[] },
}));
vi.mock("@/hooks/useCartStore", () => ({
  useCartStore: () => ({ cart: state.cart, isLoading: false, error: state.error, removeItem: () => {} }),
}));
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useDelivery", () => ({ default: () => ({ ...state.delivery, choose: async () => {}, clear: async () => {} }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

import CartModal from "@/components/CartModal";

const product = { _id: "p1", productName: { original: "Felicity IVEM6048-II" }, price: { amount: "3500", formattedAmount: "KES 3,500" }, quantity: 1 };
const fee = { _id: "d1", customLineItem: true, productName: { original: "Delivery: Gigiri, Limuru Road" }, price: { amount: "450", formattedAmount: "KES 450" }, quantity: 1 };
const area = { id: "r1", place: "Gigiri", road: "Limuru Road", price: 450 };
const render = (checkoutEnabled?: boolean) => renderToStaticMarkup(<CartModal onClose={() => {}} checkoutEnabled={checkoutEnabled} />);

beforeEach(() => {
  state.error = null;
  state.delivery = { enabled: true, loaded: true, unavailable: false, areas: [area] };
  state.cart = { lineItems: [product, fee], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
});

describe("delivery fee checkout validation", () => {
  it("checks the fresh Wix cart before redirecting for an area choice", () => {
    const source = readFileSync("src/components/CartModal.tsx", "utf8");
    expect(source).toContain("useDelivery(true, checkoutEnabled)");
    expect(source).not.toContain("needsDeliveryArea(delivery.enabled, allLines, delivery.unavailable)");
  });
});

describe("CartModal", () => {
  it("lists the products and not the delivery fee line", () => {
    const html = render();
    expect(html).toContain("Felicity IVEM6048-II");
    expect(html).not.toContain("Delivery: Gigiri");
  });

  it("keeps a catalogue product with a name that starts with the delivery prefix", () => {
    const namedProduct = { ...product, productName: { original: "Delivery: Portable inverter" }, catalogReference: { catalogItemId: "product" } };
    state.cart = { lineItems: [namedProduct, fee] };
    const html = render();
    expect(html).toContain("Delivery: Portable inverter");
    expect(html).not.toContain("Delivery: Gigiri");
  });

  it("shows the merchandise subtotal, saved delivery fee, and total as separate amounts", () => {
    const html = render(true);
    expect(html).toMatch(/Subtotal<\/span><span>KES 3,500/);
    expect(html).toMatch(/Delivery<\/span><span>KES 450/);
    expect(html).toMatch(/Total<\/span><span>KES 3,950/);
  });

  it("hides a retired saved fee when delivery is unavailable", () => {
    state.delivery = { enabled: true, loaded: true, unavailable: true, areas: [] };
    const html = render(true);
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Saved delivery fees will be removed before checkout.");
    expect(html).not.toMatch(/Delivery<\/span><span>KES 450/);
    expect(html).not.toContain("KES 3,950");
  });

  it("does not count a saved delivery fee twice when checkout has no delivery rates", () => {
    state.delivery = { enabled: false, loaded: true, unavailable: false };
    const html = render(true);
    expect(html).toMatch(/Subtotal<\/span><span>KES 3,500/);
    expect(html).toContain("Saved delivery fees will be removed before checkout.");
    expect(html).not.toMatch(/Delivery<\/span><span>KES 450/);
    expect(html).not.toContain("KES 3,950");
  });

  it("keeps the saved subtotal while delivery settings load", () => {
    state.delivery = { enabled: false, loaded: false, unavailable: false };
    const html = render(true);
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Checking delivery options.");
    expect(html).not.toContain("Saved delivery fees will be removed before checkout.");
  });

  it("subtracts all saved delivery lines from the quote subtotal", () => {
    const secondFee = { ...fee, _id: "d2", productName: { original: "Delivery: Runda" }, price: { amount: "300", formattedAmount: "KES 300" } };
    state.cart = { lineItems: [product, fee, secondFee], subtotal: { amount: "4250", formattedAmount: "KES 4,250" } };
    const html = render();
    expect(html).toMatch(/Subtotal<\/span><span>KES 3,500/);
    expect(html).not.toContain("KES 4,250");
  });

  it("marks duplicate saved delivery lines for removal instead of showing a total", () => {
    state.delivery = { enabled: false, loaded: true, unavailable: false };
    const secondFee = { ...fee, _id: "d2", productName: { original: "Delivery: Runda" }, price: { amount: "300", formattedAmount: "KES 300" } };
    state.cart = { lineItems: [product, fee, secondFee], subtotal: { amount: "4250", formattedAmount: "KES 4,250" } };
    const html = render(true);
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Saved delivery lines will be removed before checkout.");
    expect(html).not.toContain("KES 4,250");
  });

  it("lets duplicate fees reach the fresh delivery check when cached settings are on", () => {
    const secondFee = { ...fee, _id: "d2", productName: { original: "Delivery: Runda" }, price: { amount: "300", formattedAmount: "KES 300" } };
    state.cart = { lineItems: [product, fee, secondFee], subtotal: { amount: "4250", formattedAmount: "KES 4,250" } };
    const html = render(true);
    expect(html).toMatch(/<button[^>]*>Checkout<\/button>/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Checkout/);
  });

  it("asks for a current delivery area when a saved area has retired", () => {
    state.delivery = { enabled: true, loaded: true, unavailable: false, areas: [{ id: "r2", place: "Runda", road: "", price: 600 }] };
    const html = render(true);
    expect(html).toContain("Choose a current delivery area on the cart page.");
    expect(html).not.toContain("Saved delivery fees will be removed before checkout.");
  });

  it("subtracts the full saved fee quantity and flags repeated fees for review", () => {
    state.delivery = { enabled: false, loaded: true, unavailable: false };
    const repeatedFee = { ...fee, quantity: 2 };
    state.cart = { lineItems: [product, repeatedFee], subtotal: { amount: "4400", formattedAmount: "KES 4,400" } };
    const html = render(true);
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Saved delivery lines will be removed before checkout.");
    expect(html).not.toContain("KES 4,400");
  });

  it("is empty when the cart holds only a delivery fee", () => {
    state.cart = { lineItems: [fee], subtotal: { amount: "450", formattedAmount: "KES 450" } };
    expect(render()).toContain("Your cart is empty");
  });

  it("keeps the old wording when delivery fees are off", () => {
    state.delivery = { enabled: false, loaded: true, unavailable: false };
    state.cart = { lineItems: [product], subtotal: { amount: "3500", formattedAmount: "KES 3,500" } };
    expect(render(true)).toContain("Shipping and taxes calculated at checkout.");
  });

  it("offers a WhatsApp quote and keeps Wix checkout off by default", () => {
    const html = render();
    expect(html).toMatch(/href="\/cart"[^>]*>Review order<\/a>/);
    expect(html).not.toContain(">Checkout</button>");
    expect(html).toContain("Confirm delivery details with your quote.");
    expect(html).not.toContain("Delivery fee is added on the cart page.");
    expect(html).not.toContain("KES 3,950");
  });

  it("shows cart failures instead of silently leaving the mini-cart unchanged", () => {
    state.error = "We couldn't remove this item. Please try again.";
    expect(render()).toMatch(/role="alert"[^>]*>We couldn&#x27;t remove this item/);
  });

  it("uses a merchandise-only subtotal immediately in quote-only mode", () => {
    state.delivery = { enabled: false, loaded: false, unavailable: false };
    const html = render();
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).not.toContain("KES 3,950");
  });

  it("keeps the pending subtotal merchandise-only when Wix omits its subtotal", () => {
    state.delivery = { enabled: true, loaded: false, unavailable: false, areas: [] };
    state.cart = { lineItems: [product, fee] };
    expect(render(true)).toContain("Subtotal</span><span>KES 3,500");
  });

  it("formats a numeric Wix subtotal while delivery settings load", () => {
    state.delivery = { enabled: true, loaded: false, unavailable: false, areas: [] };
    state.cart = { lineItems: [product, fee], subtotal: { amount: "3950" } };
    expect(render(true)).toContain("Subtotal</span><span>KES 3,500");
  });

  it("does not include a malformed saved delivery fee in the quote subtotal", () => {
    state.cart = {
      lineItems: [product, { ...fee, price: { amount: "unknown", formattedAmount: "" } }],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render();
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Confirm delivery details with your quote.");
    expect(html).not.toContain("KES 3,950");
  });

  it("holds enabled checkout when a saved delivery fee has no valid amount", () => {
    state.cart = {
      lineItems: [product, { ...fee, price: { amount: "unknown", formattedAmount: "" } }],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render(true);
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Delivery fee will be checked before checkout.");
    expect(html).toContain("WhatsApp quote.");
    expect(html).toMatch(/<button[^>]*>Checkout/);
    expect(html).not.toContain("KES 3,950");
  });

  it("shows the goods subtotal and keeps checkout available when saved delivery fees are off", () => {
    state.delivery = { enabled: false, loaded: true, unavailable: false };
    state.cart = {
      lineItems: [product, { ...fee, price: { amount: "500", formattedAmount: "KES 500" } }],
      subtotal: { amount: "4000", formattedAmount: "KES 4,000" },
    };
    const html = render(true);
    expect(html).toContain("KES 3,500");
    expect(html).toContain("Saved delivery fees will be removed before checkout.");
    expect(html).not.toContain("KES 4,000");
    expect(html).toMatch(/<button[^>]*>Checkout<\/button>/);
    expect(html).not.toContain("KES NaN");
  });

  it("shows only one quote message for an unpriced item and an invalid delivery fee", () => {
    state.cart = {
      lineItems: [
        product,
        { ...product, _id: "p2", price: { amount: "0" } },
        { ...fee, price: { amount: "unknown", formattedAmount: "" } },
      ],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render(true);
    expect(html.match(/WhatsApp quote\./g)).toHaveLength(1);
    expect(html).toContain("before checking out");
    expect(html).not.toContain("Delivery needs confirmation.");
  });

  it("does not show a negative subtotal when the saved delivery fee exceeds the cart total", () => {
    state.cart = { lineItems: [product, fee], subtotal: { amount: "300", formattedAmount: "KES 300" } };
    const html = render();
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).not.toContain("KES -150");
  });

  it.each(["", "-450", null])("does not subtract an invalid saved delivery fee (%s)", (amount) => {
    state.cart = {
      lineItems: [product, { ...fee, price: { amount: amount as string | null, formattedAmount: "" } }],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render();
    expect(html).toContain("Subtotal</span><span>KES 3,500");
    expect(html).toContain("Confirm delivery details with your quote.");
    expect(html).not.toContain("KES 3,950");
  });

  it("shows checkout only when the owner-approved setting is enabled", () => {
    expect(render(true)).toContain(">Checkout</button>");
  });
});

it("keeps a saved quote-only item removable and blocks checkout", () => {
  state.cart = { lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }] };
  const html = render();
  expect(html).toContain("Price on request");
  expect(html).not.toContain(">Checkout</button>");
  expect(html).toMatch(/href="\/cart"[^>]*>Review order<\/a>/);
  expect(html).toContain("Remove");
  expect(html).not.toContain("before checking out");
});

it("shows the price-on-request warning when enabled checkout is unavailable", () => {
  state.cart = { lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }] };
  expect(render(true)).toContain("before checking out");
});
