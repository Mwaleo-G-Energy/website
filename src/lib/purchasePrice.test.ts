import { afterEach, describe, expect, it, vi } from "vitest";
import { DeliveryAreaRequiredError, DeliveryUnavailableError } from "./deliveryClient";
import { syncFee } from "./feeSync";
import { storefrontProductUrl, cartDeliveryFeeSummary, cartHasPrices, cartMerchandiseSubtotal, cartQuoteHref, cartOrderMessage, cartOrderHref, claimCheckoutAttempt, checkoutEnabledFromSetting, createPricedCheckout, deliveryFeeAmount, positivePrice, priceLabel, productPrice, releaseCheckoutAttempt, shouldClearDeliveryFee, variantPrice } from "./purchasePrice";

describe("checkout launch setting", () => {
  it.each([undefined, "", "false", "yes", "1"])('keeps checkout off for %s', (value) => {
    expect(checkoutEnabledFromSetting(value)).toBe(false);
  });

  it("enables checkout only when the setting explicitly says true", () => {
    expect(checkoutEnabledFromSetting("true")).toBe(true);
    expect(checkoutEnabledFromSetting(" TRUE ")).toBe(true);
  });
});

describe("checkout attempt lock", () => {
  it("allows only one cart surface to start checkout at a time", () => {
    expect(claimCheckoutAttempt()).toBe(true);
    expect(claimCheckoutAttempt()).toBe(false);
    releaseCheckoutAttempt();
    expect(claimCheckoutAttempt()).toBe(true);
    releaseCheckoutAttempt();
  });
});

describe("saved delivery fee cleanup", () => {
  it("clears old delivery lines in quote-only carts and fee-only enabled carts", () => {
    expect(shouldClearDeliveryFee(false, true, 2)).toBe(true);
    expect(shouldClearDeliveryFee(true, true, 0)).toBe(true);
  });

  it("keeps delivery lines while an enabled checkout cart still has products", () => {
    expect(shouldClearDeliveryFee(true, true, 1)).toBe(false);
    expect(shouldClearDeliveryFee(true, false, 0)).toBe(false);
  });
});

describe("storefrontProductUrl", () => {
  it("sends the shopper to this site's product page instead of the Wix-hosted one", () => {
    expect(storefrontProductUrl("https://store.mwaleogreenenergy.co.ke/product-page/4-kw-off-grid-inverter-for-24-v-backup-ivem4024-ii"))
      .toBe("https://www.mwaleogreenenergy.co.ke/4-kw-off-grid-inverter-for-24-v-backup-ivem4024-ii");
    expect(storefrontProductUrl("https://mwaleo.wixsite.com/store/product-page/ivem6048-ii/")).toBe("https://www.mwaleogreenenergy.co.ke/ivem6048-ii");
  });

  it("keeps a link that is already on this site, and drops anything else", () => {
    expect(storefrontProductUrl("https://www.mwaleogreenenergy.co.ke/ivem6048-ii")).toBe("https://www.mwaleogreenenergy.co.ke/ivem6048-ii");
    expect(storefrontProductUrl("https://store.mwaleogreenenergy.co.ke/shop")).toBeNull();
    expect(storefrontProductUrl("not a link")).toBeNull();
    expect(storefrontProductUrl(undefined)).toBeNull();
  });
});

describe("cartQuoteHref", () => {
  it("links each item to this site's product page, not the Wix-hosted store", () => {
    const text = new URL(cartQuoteHref([
      { productName: { original: "12 kW Hybrid Solar Kit" }, quantity: 1, url: { url: "https://store.mwaleogreenenergy.co.ke/product-page/12-kw-hybrid-solar-kit" } },
    ], "https://wa.me/254717338060")).searchParams.get("text") ?? "";
    expect(text).toContain("https://www.mwaleogreenenergy.co.ke/12-kw-hybrid-solar-kit");
    expect(text).not.toContain("store.mwaleogreenenergy.co.ke");
    expect(text).not.toContain("product-page");
  });

  it("starts a WhatsApp quote with cart product names and quantities", () => {
    const href = cartQuoteHref([
      { productName: { original: "Felicity IVEM6048-II" }, quantity: 2, price: { amount: "3500", formattedAmount: "KES 3,500" }, url: { url: "https://www.mwaleogreenenergy.co.ke/ivem6048-ii" } },
      { productName: { original: "48V battery" }, quantity: 1 },
    ], "https://wa.me/254717338060");
    const url = new URL(href);
    expect(url.origin + url.pathname).toBe("https://wa.me/254717338060");
    expect(url.searchParams.get("text")).toContain("Felicity IVEM6048-II (qty 2; KES 3,500)");
    expect(url.searchParams.get("text")).toContain("KES 3,500");
    expect(url.searchParams.get("text")).toContain("https://www.mwaleogreenenergy.co.ke/ivem6048-ii");
    expect(url.searchParams.get("text")).toContain("Hello Mwaleo Green Energy");
    expect(url.searchParams.get("text")).toContain("48V battery (qty 1; Price on request)");
    expect(url.searchParams.get("text")).toContain("Delivery: To be confirmed");
    expect(href).toContain("%20");
    expect(href).not.toContain("+");
  });

  it("includes selected product options and asks the shopper to confirm delivery", () => {
    const href = cartQuoteHref([{
      productName: { original: "Hybrid inverter" }, quantity: 1,
      descriptionLines: [{ name: { original: "Capacity" }, plainText: { original: "8 kW" } }],
    }], "https://wa.me/254717338060");
    const text = new URL(href).searchParams.get("text");
    expect(text).toContain("Hybrid inverter (Capacity: 8 kW) (qty 1; Price on request)");
    expect(text).toContain("Delivery: To be confirmed");
  });

  it("includes Wix colour options in the WhatsApp quote", () => {
    const href = cartQuoteHref([{
      productName: { original: "Solar panel" }, quantity: 1,
      descriptionLines: [{ name: { original: "Colour" }, colorInfo: { original: "Black" } }],
    }], "https://wa.me/254717338060");
    expect(new URL(href).searchParams.get("text")).toContain("Solar panel (Colour: Black) (qty 1; Price on request)");
  });

  it("uses the contact page if no WhatsApp URL is configured", () => {
    expect(cartQuoteHref([], null)).toBe("/contact");
    expect(cartQuoteHref([], "not a URL")).toBe("/contact");
  });

  it("keeps a WhatsApp quote available when a product name has a broken surrogate", () => {
    const href = cartQuoteHref([{ productName: { original: String.fromCharCode(0xd800) } }], "https://wa.me/254717338060");
    expect(href).toContain("wa.me/254717338060");
    expect(new URL(href).searchParams.get("text")).toContain("\uFFFD");
  });

  it("adds the quote message when the WhatsApp URL already has a query", () => {
    const url = new URL(cartQuoteHref([], "https://wa.me/254717338060?app_absent=0"));
    expect(url.searchParams.get("app_absent")).toBe("0");
    expect(url.searchParams.get("text")).toContain("Delivery: To be confirmed");
  });
});

describe("WhatsApp order handoff", () => {
  const details = { fulfilment: "discuss" as const, area: "", note: "" };
  const item = {
    productName: { original: "Felicity inverter" }, quantity: 2,
    price: { amount: "48000", formattedAmount: "KES 48,000" },
    lineItemPrice: { amount: "96000" },
    url: "https://store.mwaleogreenenergy.co.ke/product-page/felicity-inverter",
    descriptionLines: [{ name: { original: "Voltage" }, plainText: { original: "48V" } }],
  };

  it("includes the quantity, choices, storefront link and products subtotal", () => {
    const message = cartOrderMessage([item], details);
    expect(message).toContain("I would like to order");
    expect(message).toContain("Felicity inverter (Voltage: 48V) (qty 2; KES 48,000)");
    expect(message).toContain("https://www.mwaleogreenenergy.co.ke/felicity-inverter");
    expect(message).toContain("Products subtotal: KES 96,000 (VAT-inclusive)");
    expect(message).toContain("Please confirm availability, the final total and how to pay.");
  });

  it("uses line totals supplied by Wix, including its discounts", () => {
    expect(cartOrderMessage([{ ...item, lineItemPrice: { amount: "90000" } }], details)).toContain("Products subtotal: KES 90,000");
  });

  it("leaves the subtotal open when any product has no confirmed price", () => {
    const message = cartOrderMessage([item, { ...item, priceUndetermined: true }], details);
    expect(message).toContain("Price on request");
    expect(message).toContain("Products subtotal: To be confirmed");
    expect(message).not.toContain("Products subtotal: KES");
  });

  it("excludes saved delivery fees without dropping catalogue products named Delivery", () => {
    const message = cartOrderMessage([item, {
      customLineItem: true, productName: { original: "Delivery: Old area" }, price: { amount: "450" }, quantity: 1,
    }, { ...item, productName: { original: "Delivery: Portable inverter" }, catalogReference: { catalogItemId: "p2" } }], details);
    expect(message).not.toContain("Delivery: Old area");
    expect(message).toContain("Delivery: Portable inverter");
    expect(message).toContain("Products subtotal: KES 192,000");
  });

  it("includes delivery and note details, without claiming payment or a placed order", () => {
    const message = cartOrderMessage([item], { fulfilment: "delivery", area: "  Kilifi  Town ", note: " Please confirm delivery on Friday. " });
    expect(message).toContain("Delivery requested to: Kilifi Town");
    expect(message).toContain("Order note: Please confirm delivery on Friday.");
    expect(message).not.toMatch(/order placed|payment received|paid successfully/i);
    expect(cartOrderMessage([item], { ...details, fulfilment: "collection", area: "ignored" })).toContain("Collection requested: please confirm the collection point");
  });

  it("encodes notes safely, including symbols and malformed Unicode", () => {
    const note = `Solar & storage #1 ${String.fromCharCode(0xd800)}`;
    const url = new URL(cartOrderHref([item], { ...details, note }, "https://wa.me/254717338060?app_absent=0"));
    expect(url.searchParams.get("text")).toContain("Solar & storage #1");
    expect(url.searchParams.get("text")).toContain("\uFFFD");
    expect(url.searchParams.get("app_absent")).toBe("0");
    expect(url.hash).toBe("");
  });

  it.each([null, "not a URL", "javascript:alert(1)", "https://unrelated.example/"])("falls back to contact for invalid WhatsApp configuration %s", url => {
    expect(cartOrderHref([item], details, url)).toBe("/contact");
  });
});

describe("delivery fee display amount", () => {
  it.each([undefined, null, "", "   ", "-450", "unknown", "0x1C2", "1e3", Infinity])("rejects invalid fee amount %s", value => {
    expect(deliveryFeeAmount(value)).toBeNull();
  });

  it("accepts non-negative numeric fees", () => {
    expect(deliveryFeeAmount("450")).toBe(450);
    expect(deliveryFeeAmount(0)).toBe(0);
  });
});

describe("prices for checkout", () => {
  it.each([undefined, null, 0, "", -5, "0.00", "0.00001", "x", "0x20", Infinity])("treats %s as quote-only", value => {
    expect(positivePrice(value)).toBeNull();
  });

  it("uses the effective price including an explicit zero discount price", () => {
    expect(productPrice({ price: 25000, discountedPrice: 0 })).toBeNull();
    expect(productPrice({ price: 25000 })).toBe(25000);
    expect(productPrice({ price: 25000, discountedPrice: 24999.5 })).toBe(24999.5);
  });

  it("requires a managed variant price and uses the product price for unmanaged options", () => {
    expect(variantPrice(undefined, true, 5000)).toBeNull();
    expect(variantPrice(undefined, false, 5000)).toBe(5000);
    expect(variantPrice({ price: 0 }, false, 5000)).toBe(5000);
    expect(variantPrice({ price: 4500 }, true, null)).toBe(4500);
  });

  it("requires a merchandise line and permits a free delivery fee", () => {
    const fee = { customLineItem: true, productName: { original: "Delivery: CBD" }, price: { amount: "0" } };
    const paid = { price: { amount: "25000.00" } };
    expect(cartHasPrices([fee])).toBe(false);
    expect(cartHasPrices([paid, fee])).toBe(true);
    expect(cartHasPrices([paid, { ...paid, priceUndetermined: true }])).toBe(false);
    expect(cartHasPrices([paid, { ...fee, catalogReference: { catalogItemId: "product" } }])).toBe(false);
  });

  it("subtracts every saved delivery line when calculating the merchandise subtotal", () => {
    const product = { price: { amount: "3500" } };
    const firstFee = { customLineItem: true, productName: { original: "Delivery: CBD" }, price: { amount: "450" }, quantity: 1 };
    const secondFee = { customLineItem: true, productName: { original: "Delivery: Runda" }, price: { amount: "300" }, quantity: 1 };
    expect(cartDeliveryFeeSummary([product, firstFee, secondFee])).toEqual({ count: 2, amount: 750, quantityValid: true });
    expect(cartMerchandiseSubtotal([product, firstFee, secondFee], "4250")).toBe(3500);
  });

  it("keeps a cart subtotal unchanged when it has no delivery lines", () => {
    const product = { price: { amount: "3500" } };
    expect(cartDeliveryFeeSummary([product])).toEqual({ count: 0, amount: 0, quantityValid: true });
    expect(cartMerchandiseSubtotal([product], "3500")).toBe(3500);
  });

  it("calculates the goods subtotal from line prices when the Wix cart has no usable total", () => {
    const product = { price: { amount: "3500" }, quantity: 1 };
    const fee = { customLineItem: true, productName: { original: "Delivery: CBD" }, price: { amount: "unknown" }, quantity: 1 };
    expect(cartDeliveryFeeSummary([product, fee])).toEqual({ count: 1, amount: null, quantityValid: true });
    expect(cartMerchandiseSubtotal([product, fee], "3950")).toBe(3500);
    expect(cartMerchandiseSubtotal([product, { ...fee, price: { amount: "450" } }], undefined)).toBe(3500);
    expect(cartMerchandiseSubtotal([product, { ...fee, price: { amount: "450" } }], "300")).toBe(3500);
  });

  it("uses quantity to calculate merchandise when Wix omits the cart subtotal", () => {
    const product = { price: { amount: "3500" }, quantity: 2 };
    expect(cartMerchandiseSubtotal([product], undefined)).toBe(7000);
  });

  it("uses Wix's extended line price before falling back to unit price times quantity", () => {
    const discounted = { price: { amount: "3500" }, lineItemPrice: { amount: "6499.99" }, quantity: 2 };
    expect(cartMerchandiseSubtotal([discounted], undefined)).toBe(6499.99);
    expect(cartMerchandiseSubtotal([{ price: { amount: "3500" }, quantity: 2 }], undefined)).toBe(7000);
  });

  it("withholds a fee amount when Wix marks the price undetermined", () => {
    const product = { price: { amount: "3500" } };
    const fee = { customLineItem: true, productName: { original: "Delivery: CBD" }, price: { amount: "450" }, quantity: 1, priceUndetermined: true };
    expect(cartDeliveryFeeSummary([product, fee])).toEqual({ count: 1, amount: null, quantityValid: true });
    expect(cartMerchandiseSubtotal([product, fee], "3950")).toBeNull();
  });

  it("subtracts extended saved delivery fees and marks non-unit quantities for review", () => {
    const product = { price: { amount: "3500" } };
    const repeatedFee = { customLineItem: true, productName: { original: "Delivery: CBD" }, price: { amount: "450" }, quantity: 2 };
    expect(cartDeliveryFeeSummary([product, repeatedFee])).toEqual({ count: 1, amount: 900, quantityValid: false });
    expect(cartMerchandiseSubtotal([product, repeatedFee], "4400")).toBe(3500);
  });
});

describe("checkout from an existing cart", () => {
  const paid = {
    id: "p1",
    source: { catalogReference: { appId: "stores", catalogItemId: "inverter" } },
    quantityInfo: { requestedQuantity: 2, confirmedQuantity: 2 },
    pricing: { unitPrice: { amount: "5000" }, totalPrice: { amount: "10000" } },
  };
  const fee = {
    id: "fee",
    customLineItem: true,
    name: { original: "Delivery: CBD" },
    pricing: { unitPrice: { amount: "0" } },
    quantityInfo: { requestedQuantity: 1, confirmedQuantity: 1 },
  };
  const created = { checkoutId: "checkout" };
  const area = { id: "cbd", place: "CBD", road: "", price: 450 };
  const delivery = (choose = vi.fn(async (_area: typeof area) => {}), unavailable = false) => ({
    loadOptions: vi.fn(async () => ({ enabled: true, areas: [area] })),
    choose,
    remove: vi.fn(async (_ids: string[]) => {}),
    unavailable,
  });
  const currentCart = "https://www.wixapis.com/ecom/v2/carts/current";

  // Wix REST Cart V2 returns the current buyer's cart, with line totals in pricing.
  const cart = (lineItems: unknown[], fields = {}) => ({ cart: { id: "cart", lineItems, ...fields } });
  const wix = (...snapshots: ReturnType<typeof cart>[]) => {
    const fetch = vi.fn();
    for (const snapshot of snapshots) fetch.mockResolvedValueOnce(Response.json(snapshot));
    return fetch;
  };

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [],
    [fee],
    [paid, { pricing: { unitPrice: { amount: "0" } } }],
    [paid, {}],
    [{ pricing: { unitPrice: { amount: "10" }, priceUndetermined: true } }],
    [paid, { ...fee, customLineItem: false }],
    [paid, { ...fee, source: { catalogReference: { catalogItemId: "p1" } } }],
  ])("blocks a cart that no longer has valid product prices", async (...items) => {
    const create = vi.fn();
    expect(await createPricedCheckout(wix(cart(items)), create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("uses the buyer’s current-cart methods around checkout creation", async () => {
    const create = vi.fn(async () => created);
    const snapshot = cart([paid]);
    const fetch = wix(snapshot, snapshot);
    expect(await createPricedCheckout(fetch, create)).toEqual(created);
    expect(fetch.mock.calls).toEqual([
      [`${currentCart}/refresh`, expect.objectContaining({ method: "POST", body: "{}" })],
      [currentCart, { method: "GET", cache: "no-store" }],
    ]);
    expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(fetch.mock.invocationCallOrder[1]);
  });

  it.each([
    [fee],
    [paid, { pricing: { unitPrice: { amount: "0" } } }],
    [paid, { pricing: { unitPrice: { amount: "5000" }, priceUndetermined: true } }],
    [paid, { ...fee, customLineItem: false }],
    [paid, { ...fee, source: { catalogReference: { catalogItemId: "p1" } } }],
    [paid, {}],
  ])("rejects unpriced merchandise that appears while checkout is created", async (...items) => {
    const create = vi.fn(async () => created);
    expect(await createPricedCheckout(wix(cart([paid]), cart(items)), create)).toBeNull();
    expect(create).toHaveBeenCalledOnce();
  });

  it.each([
    ["a unit price change", [{ ...paid, pricing: { ...paid.pricing, unitPrice: { amount: "5200" } } }]],
    ["a line total change", [{ ...paid, pricing: { ...paid.pricing, totalPrice: { amount: "9500" } } }]],
    ["a requested quantity change", [{ ...paid, quantityInfo: { ...paid.quantityInfo, requestedQuantity: 3 } }]],
    ["a confirmed quantity change", [{ ...paid, quantityInfo: { ...paid.quantityInfo, confirmedQuantity: 1 } }]],
    ["a different product", [{ ...paid, source: { catalogReference: { appId: "stores", catalogItemId: "battery" } } }]],
    ["a new variant", [{ ...paid, source: { catalogReference: { ...paid.source.catalogReference, options: { variantId: "other" } } } }]],
    ["an added product", [paid, { ...paid, id: "p2" }]],
  ])("holds the redirect after %s even though all prices are still positive", async (_change, items) => {
    const fetch = wix(cart([paid]), cart(items));
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(fetch, create)).rejects.toThrow("Cart changed before checkout.");
    expect(create).toHaveBeenCalledOnce();
  });

  it("compares merchandise without depending on line order, option key order, or price formatting", async () => {
    const reference = paid.source.catalogReference;
    const second = { ...paid, id: "p2" };
    const before = {
      ...paid, source: { catalogReference: { ...reference, options: { variantId: "1", text: { first: "A", last: "B" } } } },
    };
    const after = {
      ...paid, source: { catalogReference: { ...reference, options: { text: { last: "B", first: "A" }, variantId: "1" } } },
      pricing: { unitPrice: { amount: "5000.00" }, totalPrice: { amount: "10000.00" } },
    };
    const fetch = wix(cart([before, second], { revision: "12" }), cart([second, after], { revision: "12" }));

    await expect(createPricedCheckout(fetch, async () => created)).resolves.toEqual(created);
  });

  it("asks for a current delivery area when multiple saved fees are found", async () => {
    const duplicateFees = [
      { ...fee, id: "fee-1", name: { original: "Delivery: Old area" } },
      { ...fee, id: "fee-2", name: { original: "Delivery: Older area" } },
    ];
    const fetch = wix(cart([paid, ...duplicateFees]));
    const create = vi.fn(async () => created);
    const options = delivery();

    await expect(createPricedCheckout(fetch, create, options))
      .rejects.toBeInstanceOf(DeliveryAreaRequiredError);
    expect(create).not.toHaveBeenCalled();
  });

  it("removes duplicate fees when adding the replacement area is unavailable", async () => {
    const secondFee = { ...fee, id: "fee-2", name: { original: "Delivery: Runda" } };
    const cleanupDelivery = delivery(vi.fn(async (_area: typeof area) => {}), true);
    const fetch = wix(cart([paid, fee, secondFee]), cart([paid]), cart([paid]));
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(fetch, create, cleanupDelivery)).resolves.toEqual(created);
    expect(cleanupDelivery.remove).toHaveBeenCalledOnce();
    expect(cleanupDelivery.remove).toHaveBeenCalledWith(["fee", "fee-2"]);
  });

  it("removes one retired saved fee when the replacement area is unavailable", async () => {
    const retiredFee = { ...fee, name: { original: "Delivery: Old area" } };
    const options = delivery(vi.fn(async (_area: typeof area) => {}), true);
    const fetch = wix(cart([paid, retiredFee]), cart([paid]), cart([paid]));
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(fetch, create, options)).resolves.toEqual(created);
    expect(options.choose).not.toHaveBeenCalled();
    expect(options.remove).toHaveBeenCalledExactlyOnceWith(["fee"]);
    expect(create).toHaveBeenCalledOnce();
  });

  it("holds the redirect when the cart revision changes even if the current items match", async () => {
    const fetch = wix(cart([paid], { revision: "12" }), cart([paid], { revision: "14" }));
    await expect(createPricedCheckout(fetch, async () => created)).rejects.toThrow("Cart changed before checkout.");
  });

  it("recalculates free delivery using the refreshed goods total and verifies the change", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const staleCart = cart([paid, { ...fee, pricing: { unitPrice: { amount: "450" } } }], { revision: "12" });
    const fixed = cart([paid, fee], { revision: "14" });
    const fetch = wix(staleCart, fixed, fixed);
    const choose = vi.fn(async () => {});
    const create = vi.fn(async () => created);
    expect(await createPricedCheckout(fetch, create, delivery(choose))).toEqual(created);
    expect(choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(choose.mock.invocationCallOrder[0]);
    expect(choose.mock.invocationCallOrder[0]).toBeLessThan(fetch.mock.invocationCallOrder[1]);
    expect(fetch.mock.invocationCallOrder[1]).toBeLessThan(create.mock.invocationCallOrder[0]);
  });

  it("asks the shopper to review the total if a cart no longer qualifies for free delivery", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const goods = { ...paid, pricing: { ...paid.pricing, totalPrice: { amount: "9999.99" } } };
    const staleCart = cart([goods, fee]);
    const fixed = cart([goods, { ...fee, pricing: { unitPrice: { amount: "450" } } }]);
    const options = delivery();
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(wix(staleCart, fixed), create, options))
      .rejects.toThrow("Delivery is now KES 450. Review your new total before checking out.");
    expect(options.choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    [paid],
    [paid, fee],
    [paid, fee, fee],
  ])("tries replacing a stale fee once and blocks checkout if the result is still invalid", async (...items) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const fetch = wix(cart([paid, fee]), cart(items));
    const create = vi.fn(async () => created);
    const choose = vi.fn(async () => {});
    await expect(createPricedCheckout(fetch, create, delivery(choose, true)))
      .rejects.toThrow("Delivery fee changed");
    expect(choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(create).not.toHaveBeenCalled();
  });

  it("waits for a running delivery update before refreshing prices", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    let release = () => {};
    const updating = syncFee({ current: null }, area, true, () => new Promise<void>(resolve => { release = resolve; }), vi.fn());
    const snapshot = cart([paid, fee]);
    const fetch = wix(snapshot, snapshot);
    const choose = vi.fn(async () => {});
    const pending = createPricedCheckout(fetch, async () => created, delivery(choose));
    expect(fetch).not.toHaveBeenCalled();
    release();
    await updating;
    await expect(pending).resolves.toEqual(created);
    expect(choose).not.toHaveBeenCalled();
  });

  it("uses the VAT-inclusive goods line total when Wix includes VAT, even with a cart-wide coupon", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const before = cart([paid, fee], { taxInfo: { pricesIncludeTax: true } });
    const withCoupon = cart([paid, fee], {
      taxInfo: { pricesIncludeTax: true },
      coupons: [{ id: "coupon", code: "ORDER-DISCOUNT" }],
    });
    const choose = vi.fn();
    await expect(createPricedCheckout(wix(before, withCoupon), async () => created, delivery(choose)))
      .resolves.toEqual(created);
    expect(choose).not.toHaveBeenCalled();
  });

  it.each(["0", "450"])("holds the redirect if prices change during checkout creation and the latest fee is %s", async (amount) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const changed = { pricing: { ...paid.pricing, totalPrice: { amount: "9999.99" } } };
    const fetch = wix(cart([paid, fee]), cart([changed, { ...fee, pricing: { unitPrice: { amount } } }]));
    const choose = vi.fn();
    await expect(createPricedCheckout(fetch, async () => created, delivery(choose)))
      .rejects.toThrow("Delivery fee changed");
    expect(choose).not.toHaveBeenCalled();
  });

  it("asks for a current area when a retired fee remains and delivery is available", async () => {
    const fetch = wix(cart([paid, { ...fee, name: { original: "Delivery: Retired area" } }]));
    const choose = vi.fn();
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(fetch, create, delivery(choose)))
      .rejects.toMatchObject({
        message: "Choose a current delivery area before checking out.",
        areas: [area],
      });
    expect(choose).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("passes through current choices when the area is retired during repricing", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const currentAreas = [{ ...area, id: "current", place: "Runda" }];
    const choose = vi.fn().mockRejectedValue(new DeliveryAreaRequiredError("Choose a current delivery area.", currentAreas));
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(wix(cart([paid, fee])), create, delivery(choose)))
      .rejects.toMatchObject({ areas: currentAreas });
    expect(create).not.toHaveBeenCalled();
  });

  it("returns delivery choices when the cart needs a fee but has no saved area", async () => {
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(cart([paid])), create, delivery()))
      .rejects.toMatchObject({ message: "Choose a delivery area before checking out.", areas: [area] });
    expect(create).not.toHaveBeenCalled();
  });

  it("blocks a saved delivery fee when no removal action is available", async () => {
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(cart([paid, fee])), create)).rejects.toThrow("could not be cleared");
    expect(create).not.toHaveBeenCalled();
  });

  it("removes saved delivery fees when the checkout rate lookup reports fees off", async () => {
    const product = { ...paid, id: "p2", name: { original: "Delivery: Portable inverter" } };
    const cleared = cart([paid, product]);
    const fetch = wix(cart([paid, product, fee, { ...fee, id: "another-fee" }]), cleared, cleared);
    const create = vi.fn(async () => created);
    const options = delivery();
    options.loadOptions.mockResolvedValue({ enabled: false, areas: [] });

    await expect(createPricedCheckout(fetch, create, options)).resolves.toEqual(created);
    expect(options.loadOptions).toHaveBeenCalledOnce();
    expect(options.choose).not.toHaveBeenCalled();
    expect(options.remove).toHaveBeenCalledExactlyOnceWith(["fee", "another-fee"]);
    expect(options.remove.mock.invocationCallOrder[0]).toBeLessThan(fetch.mock.invocationCallOrder[1]);
    expect(fetch.mock.invocationCallOrder[1]).toBeLessThan(create.mock.invocationCallOrder[0]);
  });

  it("clears the stale delivery line if repricing reports that delivery is unavailable", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const stale = cart([paid, fee]);
    const cleared = cart([paid]);
    const options = delivery();
    options.choose.mockRejectedValueOnce(new DeliveryUnavailableError("Delivery unavailable"));

    await expect(createPricedCheckout(wix(stale, stale, cleared, cleared), async () => created, options))
      .resolves.toEqual(created);
    expect(options.choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(options.remove).toHaveBeenCalledExactlyOnceWith(["fee"]);
  });

  it("stops before checkout if an old fee remains after removal", async () => {
    const stale = cart([paid, fee]);
    const options = delivery();
    options.loadOptions.mockResolvedValue({ enabled: false, areas: [] });
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(wix(stale, stale), create, options)).rejects.toThrow("could not be cleared");
    expect(create).not.toHaveBeenCalled();
  });

  it("holds the redirect if a delivery fee reappears after removal", async () => {
    const stale = cart([paid, fee]);
    const options = delivery();
    options.loadOptions.mockResolvedValue({ enabled: false, areas: [] });

    await expect(createPricedCheckout(wix(stale, cart([paid]), stale), async () => created, options))
      .rejects.toThrow("could not be cleared");
  });

  it("stops if merchandise changes while the delivery fee is being repriced", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const stale = cart([paid, fee]);
    const changedProduct = { ...paid, quantityInfo: { requestedQuantity: 3, confirmedQuantity: 3 } };
    const changed = cart([changedProduct, { ...fee, pricing: { unitPrice: { amount: "450" } } }]);
    const create = vi.fn(async () => created);
    const options = delivery();
    await expect(createPricedCheckout(wix(stale, changed), create, options))
      .rejects.toThrow("Cart changed before checkout.");
    expect(options.choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(create).not.toHaveBeenCalled();
  });

  it("stops if merchandise changes while a stale delivery fee is removed", async () => {
    const stale = cart([paid, fee]);
    const changedProduct = { ...paid, pricing: { ...paid.pricing, totalPrice: { amount: "15000" } } };
    const changed = cart([changedProduct]);
    const options = delivery();
    options.loadOptions.mockResolvedValue({ enabled: false, areas: [] });
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(stale, changed), create, options))
      .rejects.toThrow("Cart changed before checkout.");
    expect(create).not.toHaveBeenCalled();
  });

  it("saves a higher delivery rate and waits for the shopper to confirm the new total", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const stale = cart([paid, { ...fee, pricing: { unitPrice: { amount: "450" } } }]);
    const current = cart([paid, { ...fee, pricing: { unitPrice: { amount: "600" } } }]);
    const changedArea = { ...area, price: 600 };
    const options = delivery();
    options.loadOptions.mockResolvedValue({ enabled: true, areas: [changedArea] });

    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(stale, current), create, { ...options, displayedFee: 450 }))
      .rejects.toThrow("Delivery is now KES 600. Review your new total before checking out.");
    expect(options.choose).toHaveBeenCalledExactlyOnceWith(changedArea);
    expect(create).not.toHaveBeenCalled();

    await expect(createPricedCheckout(wix(current, current), create, { ...options, displayedFee: 600 }))
      .resolves.toEqual(created);
    expect(options.choose).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledOnce();
  });

  it("asks the shopper to review an increase that was saved after they saw the earlier fee", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "20000");
    const current = cart([paid, { ...fee, pricing: { unitPrice: { amount: "450" } } }]);
    const options = delivery();
    const create = vi.fn(async () => created);

    await expect(createPricedCheckout(wix(current), create, { ...options, displayedFee: 300 }))
      .rejects.toThrow("Delivery is now KES 450. Review your new total before checking out.");
    expect(options.choose).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("allows retry after checkout recovers from cached-off delivery settings", async () => {
    const snapshot = cart([paid, { ...fee, pricing: { unitPrice: { amount: "450" } } }]);
    const options = delivery();
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(snapshot), create, { ...options, displayedFee: null }))
      .rejects.toThrow("Delivery is now KES 450. Review your new total before checking out.");
    await expect(createPricedCheckout(wix(snapshot, snapshot), create, { ...options, displayedFee: 450 })).resolves.toEqual(created);
    expect(create).toHaveBeenCalledOnce();
  });

  it("keeps checkout available when delivery is unavailable and the cart has no delivery fee", async () => {
    const snapshot = cart([paid]);
    expect(await createPricedCheckout(wix(snapshot, snapshot), async () => created, delivery(undefined, true))).toEqual(created);
  });

  it("holds the redirect if the fee disappears while checkout is created, even with delivery unavailable", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    await expect(createPricedCheckout(wix(cart([paid, fee]), cart([paid])), async () => created, delivery(undefined, true))).rejects.toThrow("Delivery fee changed");
  });

  it("holds the redirect if the confirmed delivery quantity is wrong", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const duplicateQuantity = { ...fee, quantityInfo: { requestedQuantity: 2, confirmedQuantity: 2 } };
    await expect(createPricedCheckout(wix(cart([paid, fee]), cart([paid, duplicateQuantity])), async () => created, delivery())).rejects.toThrow("Delivery fee changed");
  });

  it("holds the redirect if the current cart changed during checkout creation", async () => {
    const fetch = wix(cart([paid]), cart([paid], { id: "another-cart" }));
    await expect(createPricedCheckout(fetch, async () => created)).rejects.toThrow("Cart changed");
  });

  it("holds the redirect when the latest cart cannot be verified", async () => {
    const fetch = wix(cart([paid])).mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(createPricedCheckout(fetch, async () => created)).rejects.toThrow("Could not check cart prices");
  });

  it("holds checkout when the refreshed prices cannot be read", async () => {
    const create = vi.fn();
    for (const response of [new Response(null, { status: 503 }), Response.json({})]) {
      await expect(createPricedCheckout(async () => response, create)).rejects.toThrow();
    }
    expect(create).not.toHaveBeenCalled();
  });
});

describe("price label", () => {
  it("shows prices with thousands separators", () => {
    expect(priceLabel(124000)).toBe("KES 124,000");
    expect(priceLabel(1594960)).toBe("KES 1,594,960");
    expect(priceLabel(13020)).toBe("KES 13,020");
  });

  it("asks for a quote when there is no price", () => {
    expect(priceLabel(null)).toBe("Price on request");
  });
});
