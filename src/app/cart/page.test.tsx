import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  cart: {} as Record<string, unknown>,
  hasLoaded: true,
  error: null as string | null,
  delivery: { enabled: false, areas: [] as unknown[], loaded: true, unavailable: false } as { enabled: boolean; areas: unknown[]; loaded: boolean; unavailable: boolean },
}));

vi.mock("@/hooks/useCartStore", () => ({
  useCartStore: () => ({ cart: store.cart, hasLoaded: store.hasLoaded, error: store.error, isLoading: false, removeItem: () => {}, getCart: () => {} }),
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
const renderEnabled = () => {
  vi.stubEnv("NEXT_PUBLIC_MWALEO_CHECKOUT_ENABLED", "true");
  try {
    return render();
  } finally {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_CHECKOUT_ENABLED", "false");
  }
};

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_MWALEO_CHECKOUT_ENABLED", "false");
  store.hasLoaded = true;
  store.error = null;
  store.cart = { lineItems: [product], subtotal: { amount: "3500", formattedAmount: "KES 3,500" } };
  store.delivery = { enabled: false, areas: [], loaded: true, unavailable: false };
});

describe("Cart page when delivery fees are off", () => {
  it("offers retry after a failed first mutation instead of waiting forever for the initial cart read", () => {
    store.cart = {};
    store.hasLoaded = false;
    store.error = "We couldn't add this item. Please try again.";
    const html = render();
    expect(html).toContain(store.error.replace("'", "&#x27;"));
    expect(html).toContain("Try again</button>");
    expect(html).not.toContain("Loading your cart");
    expect(html).not.toContain("Your cart is empty");
    expect(html).not.toMatch(/disabled=""[^>]*>Try again/);
  });

  it("offers a WhatsApp quote and keeps Wix checkout off by default", () => {
    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).not.toContain("Proceed to Checkout");
    expect(html).toContain("Continue on WhatsApp");
    expect(html).toContain("wa.me/254717338060");
    expect(html).toContain("Delivery costs are confirmed on WhatsApp.");
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
  });

  it("keeps checkout available when the operator explicitly enables it", () => {
    const html = renderEnabled();
    expect(html).not.toContain('role="combobox"');
    expect(html).toMatch(/<button[^>]*>Proceed to Checkout<\/button>/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  });

  it("keeps the saved total visible while delivery settings load", () => {
    store.delivery = { enabled: false, areas: [], loaded: false, unavailable: false };
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    const html = renderEnabled();
    expect(html).toMatch(/Subtotal \(1 item\)<\/span><span[^>]*>KES 3,500/);
    expect(html).toMatch(/Total<\/span><span>KES 3,950/);
    expect(html).toContain("Checking delivery options");
    expect(html).not.toContain("Will be removed before checkout");
  });

  it("keeps a saved delivery fee in the total while Wix omits subtotal", () => {
    store.delivery = { enabled: true, areas: [], loaded: false, unavailable: false };
    store.cart = { lineItems: [product, delivery] };
    const html = renderEnabled();
    expect(html).toMatch(/Subtotal \(1 item\)<\/span><span[^>]*>KES 3,500/);
    expect(html).toMatch(/Total<\/span><span>KES 3,950/);
  });

  it("formats Wix numeric subtotal while delivery settings load", () => {
    store.delivery = { enabled: true, areas: [], loaded: false, unavailable: false };
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950" } };
    const html = renderEnabled();
    expect(html).toMatch(/Subtotal \(1 item\)<\/span><span[^>]*>KES 3,500/);
    expect(html).toMatch(/Total<\/span><span>KES 3,950/);
  });

  it("does not let a stale malformed delivery fee block checkout when fees are off", () => {
    store.cart = {
      lineItems: [product, { ...delivery, price: { amount: "unknown", formattedAmount: "" } }],
      subtotal: { amount: "3500", formattedAmount: "KES 3,500" },
    };
    const html = renderEnabled();
    expect(html).toMatch(/<button[^>]*>Proceed to Checkout<\/button>/);
    expect(html).not.toContain("Delivery needs confirmation.");
  });

  it("does not show a NaN or negative subtotal for a stale fee when delivery is off", () => {
    store.cart = {
      lineItems: [product, delivery],
      subtotal: { amount: "300", formattedAmount: "KES 300" },
    };
    const html = renderEnabled();
    expect(html).toMatch(/Products subtotal<\/span><span[^>]*>KES 3,500/);
    expect(html).toMatch(/Total<\/span><span>KES 3,500/);
    expect(html).not.toContain("KES 300");
    expect(html).not.toContain("KES NaN");
    expect(html).not.toContain("KES -150");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  });

  it("preserves fractional product totals when removing a stale delivery fee", () => {
    store.cart = {
      lineItems: [{ ...product, price: { amount: "3500.49", formattedAmount: "KES 3,500.49" } }, delivery],
      subtotal: { amount: "3950.49", formattedAmount: "KES 3,950.49" },
    };
    const html = renderEnabled();
    expect(html).toMatch(/Total<\/span><span>KES 3,500\.49/);
  });

});

describe("Cart page when delivery fees are on", () => {
  beforeEach(() => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: false };
  });

  it("offers a quote without requiring a delivery area", () => {
    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).toContain("Continue on WhatsApp");
    expect(html).toContain("Delivery costs are confirmed on WhatsApp.");
  });

  it("holds checkout until enabled delivery settings have loaded", () => {
    store.delivery = { enabled: false, areas: [], loaded: false, unavailable: false };
    const html = renderEnabled();
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  });

  it("requires a current delivery area before enabled checkout", () => {
    const html = renderEnabled();
    expect(html).toContain('role="combobox"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
    expect(html).toContain("Choose a delivery area to continue.");
  });

  it("lets duplicate saved delivery fees reach fresh checkout validation", () => {
    const secondFee = { ...delivery, _id: "d2", productName: { original: "Delivery: Runda" } };
    store.cart = { lineItems: [product, delivery, secondFee], subtotal: { amount: "4400", formattedAmount: "KES 4,400" } };
    const html = renderEnabled();
    expect(html).not.toContain("Choose a current delivery area to continue.");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  });

  it("keeps enabled checkout open when delivery could not be added", () => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: true };
    const html = renderEnabled();
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
    expect(html).toContain("Request a quote on WhatsApp.");
    expect(html).toContain('href="https://wa.me/254717338060?text=');
  });

  it("includes a valid saved fee in the total when Wix omits subtotal and delivery is unavailable", () => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: true };
    store.cart = { lineItems: [product, delivery] };
    const html = renderEnabled();
    expect(html).toMatch(/Delivery<\/span><span[^>]*>KES 450/);
    expect(html).toMatch(/Total<\/span><span>KES 3,950/);
  });

  it("keeps quote requests available while delivery settings are loading", () => {
    store.delivery = { enabled: false, areas: [], loaded: false, unavailable: false };
    expect(render()).toContain("Continue on WhatsApp");
  });

  it("keeps quote-only mode free of a checkout fee error", () => {
    store.delivery = { enabled: true, areas, loaded: true, unavailable: true };
    const html = render();
    expect(html).toContain("Continue on WhatsApp");
    expect(html).not.toMatch(/could not add the delivery fee/i);
    expect(html).toContain("WhatsApp");
  });

  it("hides a saved delivery fee from quote totals and leaves delivery to the quote", () => {
    store.cart = {
      lineItems: [product, delivery],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = render();
    expect(html).toContain("Delivery costs are confirmed on WhatsApp.");
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
    expect(html).toContain("KES 3,500");
    expect(html).not.toContain("KES 3,950");
    expect(html).toContain("Continue on WhatsApp");
  });

  it("subtracts every saved delivery line from the quote merchandise subtotal", () => {
    const secondDelivery = { ...delivery, _id: "d2", productName: { original: "Delivery: Runda" }, price: { amount: "300", formattedAmount: "KES 300" } };
    store.cart = {
      lineItems: [product, delivery, secondDelivery],
      subtotal: { amount: "4250", formattedAmount: "KES 4,250" },
    };
    const html = render();
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
    expect(html).toContain("Delivery costs are confirmed on WhatsApp.");
    expect(html).not.toContain("KES 4,250");
  });

  it("shows the goods total and marks saved delivery fees for removal when checkout has no delivery rates", () => {
    store.delivery = { enabled: false, areas: [], loaded: true, unavailable: false };
    store.cart = {
      lineItems: [product, delivery],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    const html = renderEnabled();
    expect(html).toMatch(/Products subtotal<\/span><span[^>]*>KES 3,500/);
    expect(html).toContain("Will be removed before checkout");
    expect(html).toMatch(/Total<\/span><span>KES 3,500/);
    expect(html).not.toContain("KES 3,950");
  });

  it("does not include a malformed saved delivery fee in quote totals", () => {
    const malformedDelivery = { ...delivery, price: { amount: "unknown", formattedAmount: "" } };
    store.cart = { lineItems: [product, malformedDelivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    const html = render();
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
    expect(html).not.toContain("KES 3,950");
  });

  it("does not show a partial total when any item needs a quote", () => {
    store.cart = {
      lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }],
      subtotal: { amount: "3500", formattedAmount: "KES 3,500" },
    };
    const html = render();
    expect(html).toContain("Price on request");
    expect(html).toMatch(/Products subtotal<\/span><strong>To be confirmed/);
    expect(html).not.toMatch(/Products subtotal<\/span><strong>KES 3,500/);
  });

  it("treats a delivery-only quote cart as empty", () => {
    store.cart = { lineItems: [delivery], subtotal: { amount: "450", formattedAmount: "KES 450" } };
    const html = render();
    expect(html).toContain("Your cart is empty");
    expect(html).not.toContain("KES 450");
  });

  it.each(["", "-450", null])("does not subtract an invalid saved delivery fee (%s)", (amount) => {
    const malformedDelivery = { ...delivery, price: { amount: amount as string | null, formattedAmount: "" } };
    store.cart = { lineItems: [product, malformedDelivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    const html = render();
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
    expect(html).not.toContain("KES 3,950");
  });

  it("does not show a negative subtotal when the saved delivery fee exceeds the cart total", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "300", formattedAmount: "KES 300" } };
    const html = render();
    expect(html).toMatch(/Products subtotal<\/span><strong>KES 3,500/);
    expect(html).not.toContain("KES -150");
  });

  it("shows saved delivery and holds checkout when the saved area is no longer available", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    store.delivery.areas = areasFromRates([{ id: "r2", places: "RUNDA", road: "", price: 600 }]);
    const html = renderEnabled();
    expect(html).toContain('role="combobox"');
    expect(html).toContain("Choose a current delivery area to continue.");
    expect(html).not.toContain("Gigiri");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  });

  it("includes a valid saved delivery fee in the total when checkout is enabled", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    store.delivery.areas = areas;
    const html = renderEnabled();
    expect(html).toMatch(/Delivery<\/span><span[^>]*>KES 450/);
    expect(html).toMatch(/Total<\/span><span[^>]*>KES 3,950/);
  });

  it("holds checkout and avoids displaying malformed delivery fees as free", () => {
    store.cart = {
      lineItems: [product, { ...delivery, price: { amount: "unknown", formattedAmount: "" } }],
      subtotal: { amount: "3950", formattedAmount: "KES 3,950" },
    };
    store.delivery.areas = areas;
    const html = renderEnabled();
    expect(html).toContain("Confirm delivery");
    expect(html).toContain("Delivery fee will be checked before checkout.");
    expect(html).toContain("Request a quote on WhatsApp.");
    expect(html).toContain("wa.me/254717338060");
    expect(html).toMatch(/Subtotal \(1 item\)<\/span><span[^>]*>Confirm with your quote/);
    expect(html).toMatch(/Total<\/span><span>Confirm with your quote/);
    expect(html).toMatch(/<button[^>]*>Proceed to Checkout/);
    expect(html).not.toContain("KES 3,950");
  });

  it("does not treat a hidden invalid delivery fee as approved for checkout", () => {
    const source = readFileSync("src/app/cart/page.tsx", "utf8");
    expect(source).toContain("displayedFee: delivery.enabled && !retiredArea && !invalidDeliveryFee ? deliveryFee : null");
  });

  it("does not display a delivery fee or selected area price when that fee exceeds the total", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "300", formattedAmount: "KES 300" } };
    store.delivery.areas = areas;
    const html = renderEnabled();
    expect(html).toMatch(/Delivery<\/span><span[^>]*>Confirm delivery/);
    expect(html).toContain("Delivery fee will be checked before checkout.");
    expect(html).not.toContain("KES 450");
  });

  it("lets the shopper request a quote when a saved delivery area has retired", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    store.delivery.areas = areasFromRates([{ id: "r2", places: "RUNDA", road: "", price: 600 }]);

    const html = render();
    expect(html).not.toContain('role="combobox"');
    expect(html).toContain("Continue on WhatsApp");
  });

  it("lists only products as cart items, with no Remove button on the delivery fee", () => {
    store.cart = { lineItems: [product, delivery], subtotal: { amount: "3950", formattedAmount: "KES 3,950" } };
    const html = render();
    expect((html.match(/>Remove</g) ?? []).length).toBe(1);
    expect((html.match(/aria-label="Quantity for /g) ?? []).length).toBe(1);
  });

  it("lists a catalogue product whose name starts with the delivery prefix", () => {
    const namedProduct = { ...product, productName: { original: "Delivery: Portable inverter" }, catalogReference: { catalogItemId: "product" } };
    store.cart = { lineItems: [namedProduct], subtotal: { amount: "3500", formattedAmount: "KES 3,500" } };
    const html = render();
    expect(html).toContain("Delivery: Portable inverter");
    expect(html).toContain("Remove");
    expect(html).toContain("Continue on WhatsApp");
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
    expect(html).toContain("Add the equipment you need, then return here to arrange your order with Mwaleo.");
    expect(html).toMatch(/href="\/shop">Browse products<\/a>/);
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

it("keeps an unpriced item removable and offers a quote", () => {
  store.cart = { lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }] };
  const html = render();
  expect(html).not.toContain("Remove items marked");
  expect(html).not.toContain("Proceed to Checkout");
  expect(html).toContain("Continue on WhatsApp");
  expect(html).toContain("Remove");
});

it("explains that an unpriced item must be removed before enabled checkout", () => {
  store.cart = { lineItems: [product, { ...product, _id: "p2", price: { amount: "0" } }] };
  const html = renderEnabled();
  expect(html).toContain("Price on request");
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Proceed to Checkout/);
  expect(html).toContain("Remove");
});
