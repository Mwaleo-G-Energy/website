import { afterEach, describe, expect, it, vi } from "vitest";
import { syncFee } from "./feeSync";
import { cartHasPrices, createPricedCheckout, positivePrice, productPrice, variantPrice } from "./purchasePrice";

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
    const fee = { productName: { original: "Delivery: CBD" }, price: { amount: "0" } };
    const paid = { price: { amount: "25000.00" } };
    expect(cartHasPrices([fee])).toBe(false);
    expect(cartHasPrices([paid, fee])).toBe(true);
    expect(cartHasPrices([paid, { ...paid, priceUndetermined: true }])).toBe(false);
    expect(cartHasPrices([paid, { ...fee, catalogReference: { catalogItemId: "product" } }])).toBe(false);
  });
});

describe("checkout from an existing cart", () => {
  const paid = {
    source: { catalogReference: { catalogItemId: "inverter" } },
    pricing: { unitPrice: { amount: "5000" }, totalPrice: { amount: "10000" } },
  };
  const fee = {
    customLineItem: true,
    name: { original: "Delivery: CBD" },
    pricing: { unitPrice: { amount: "0" } },
    quantityInfo: { requestedQuantity: 1, confirmedQuantity: 1 },
  };
  const created = { checkoutId: "checkout" };
  const area = { id: "cbd", place: "CBD", road: "", price: 450 };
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
    ["10000", "450", "0"],
    ["9999.99", "0", "450"],
  ])("reprices delivery from the refreshed goods total of %s and verifies the change", async (total, stale, expected) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const goods = { pricing: { ...paid.pricing, totalPrice: { amount: total } } };
    const staleCart = cart([goods, { ...fee, pricing: { unitPrice: { amount: stale } } }]);
    const fixed = cart([goods, { ...fee, pricing: { unitPrice: { amount: expected } } }]);
    const fetch = wix(staleCart, fixed, fixed);
    const choose = vi.fn(async () => {});
    const create = vi.fn(async () => created);
    expect(await createPricedCheckout(fetch, create, { areas: [area], choose, unavailable: false })).toEqual(created);
    expect(choose).toHaveBeenCalledExactlyOnceWith(area);
    expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(choose.mock.invocationCallOrder[0]);
    expect(choose.mock.invocationCallOrder[0]).toBeLessThan(fetch.mock.invocationCallOrder[1]);
    expect(fetch.mock.invocationCallOrder[1]).toBeLessThan(create.mock.invocationCallOrder[0]);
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
    await expect(createPricedCheckout(fetch, create, { areas: [area], choose, unavailable: true }))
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
    const pending = createPricedCheckout(fetch, async () => created, { areas: [area], choose, unavailable: false });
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
    await expect(createPricedCheckout(wix(before, withCoupon), async () => created, { areas: [area], choose, unavailable: false }))
      .resolves.toEqual(created);
    expect(choose).not.toHaveBeenCalled();
  });

  it.each(["0", "450"])("holds the redirect if prices change during checkout creation and the latest fee is %s", async (amount) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const changed = { pricing: { ...paid.pricing, totalPrice: { amount: "9999.99" } } };
    const fetch = wix(cart([paid, fee]), cart([changed, { ...fee, pricing: { unitPrice: { amount } } }]));
    const choose = vi.fn();
    await expect(createPricedCheckout(fetch, async () => created, { areas: [area], choose, unavailable: false }))
      .rejects.toThrow("Delivery fee changed");
    expect(choose).not.toHaveBeenCalled();
  });

  it.each([false, true])("rejects an outdated delivery area in the refreshed cart when delivery is unavailable: %s", async (unavailable) => {
    const fetch = wix(cart([paid, { ...fee, name: { original: "Delivery: Retired area" } }]));
    const choose = vi.fn();
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(fetch, create, { areas: [area], choose, unavailable }))
      .rejects.toThrow("Choose a current delivery area");
    expect(choose).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects a saved delivery fee when rates could not be loaded", async () => {
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(wix(cart([paid, fee])), create)).rejects.toThrow("Choose a current delivery area");
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps checkout available when delivery is unavailable and the cart has no delivery fee", async () => {
    const snapshot = cart([paid]);
    expect(await createPricedCheckout(wix(snapshot, snapshot), async () => created, {
      areas: [area], choose: vi.fn(), unavailable: true,
    })).toEqual(created);
  });

  it("holds the redirect if the fee disappears while checkout is created, even with delivery unavailable", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    await expect(createPricedCheckout(wix(cart([paid, fee]), cart([paid])), async () => created, {
      areas: [area], choose: vi.fn(), unavailable: true,
    })).rejects.toThrow("Delivery fee changed");
  });

  it("holds the redirect if the confirmed delivery quantity is wrong", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const duplicateQuantity = { ...fee, quantityInfo: { requestedQuantity: 2, confirmedQuantity: 2 } };
    await expect(createPricedCheckout(wix(cart([paid, fee]), cart([paid, duplicateQuantity])), async () => created, {
      areas: [area], choose: vi.fn(), unavailable: false,
    })).rejects.toThrow("Delivery fee changed");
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
