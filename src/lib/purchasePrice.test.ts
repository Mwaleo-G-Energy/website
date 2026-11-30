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
  const paid = { pricing: { unitPrice: { amount: "5000" }, totalPrice: { amount: "10000" } } };
  const fee = { customLineItem: true, name: { original: "Delivery: CBD" }, pricing: { unitPrice: { amount: "0" } } };
  const checkoutProduct = { price: { amount: "5000" }, totalPriceBeforeTax: { amount: "10000" }, quantity: 2 };
  const checkoutFee = { customLineItem: true, productName: fee.name, price: { amount: "0" }, quantity: 1 };
  const created = { checkoutId: "checkout" };
  const area = { id: "cbd", place: "CBD", road: "", price: 450 };

  const wix = (cartLines: unknown[], checkoutLines: unknown[], pricesIncludeTax = false) => vi.fn(async (_url: string, init: RequestInit) =>
    init.method === "GET"
      ? Response.json({ checkout: { lineItems: checkoutLines } })
      : Response.json({ cart: { lineItems: cartLines, taxInfo: { pricesIncludeTax } } })
  );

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
    const fetch = vi.fn(async () => Response.json({ cart: { lineItems: items } }));
    expect(await createPricedCheckout(fetch, create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("refreshes cart prices, creates the checkout and validates its final prices", async () => {
    const create = vi.fn(async () => created);
    const fetch = wix([paid, fee], [checkoutProduct, checkoutFee]);
    expect(await createPricedCheckout(fetch, create)).toEqual(created);
    expect(fetch).toHaveBeenCalledWith("https://www.wixapis.com/ecom/v2/carts/current/refresh", expect.objectContaining({ method: "POST" }));
    expect(fetch).toHaveBeenCalledWith("https://www.wixapis.com/ecom/v1/checkouts/checkout", { method: "GET" });
    expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(fetch.mock.invocationCallOrder[1]);
  });

  it.each([
    [checkoutFee],
    [checkoutProduct, { price: { amount: "0" } }],
    [checkoutProduct, { price: { amount: "5000" }, priceUndetermined: true }],
    [checkoutProduct, { ...checkoutFee, customLineItem: false }],
    [checkoutProduct, { ...checkoutFee, catalogReference: { catalogItemId: "p1" } }],
    [checkoutProduct, {}],
  ])("rejects unpriced merchandise in the checkout even when the refreshed cart is priced", async (...items) => {
    const create = vi.fn(async () => created);
    expect(await createPricedCheckout(wix([paid, fee], items), create)).toBeNull();
    expect(create).toHaveBeenCalledOnce();
  });

  it.each([
    ["10000", "450", "0"],
    ["9999.99", "0", "450"],
  ])("reprices delivery from the refreshed goods total of %s before creating checkout", async (total, stale, expected) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const fetch = wix(
      [
        { pricing: { ...paid.pricing, totalPrice: { amount: total } } },
        { ...fee, pricing: { unitPrice: { amount: stale } } },
      ],
      [{ ...checkoutProduct, totalPriceBeforeTax: { amount: total } }, { ...checkoutFee, price: { amount: expected } }]
    );
    const choose = vi.fn(async () => {});
    const create = vi.fn(async () => created);
    expect(await createPricedCheckout(fetch, create, { areas: [area], choose, unavailable: false })).toEqual(created);
    expect(choose).toHaveBeenCalledWith(area);
    expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(choose.mock.invocationCallOrder[0]);
    expect(choose.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
  });

  it("waits for a running delivery update before refreshing prices", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    let release = () => {};
    const updating = syncFee({ current: null }, area, true, () => new Promise<void>(resolve => { release = resolve; }), vi.fn());
    const fetch = wix([paid, fee], [checkoutProduct, checkoutFee]);
    const choose = vi.fn(async () => {});
    const pending = createPricedCheckout(fetch, async () => created, { areas: [area], choose, unavailable: false });
    expect(fetch).not.toHaveBeenCalled();
    release();
    await updating;
    await expect(pending).resolves.toEqual(created);
    expect(choose).not.toHaveBeenCalled();
  });

  it("holds checkout when the actual goods subtotal changes and leaves the delivery fee stale", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const discountedProduct = {
      ...checkoutProduct,
      lineItemPrice: { amount: "10000" },
      totalPriceBeforeTax: { amount: "9999.99" },
      totalPriceAfterTax: { amount: "11599.99" },
    };
    const fetch = wix([paid, fee], [discountedProduct, checkoutFee]);
    const choose = vi.fn(async () => {});
    await expect(createPricedCheckout(fetch, async () => created, { areas: [area], choose, unavailable: false }))
      .rejects.toThrow("Delivery fee changed");
    expect(choose).not.toHaveBeenCalled();
  });

  it("uses the VAT-inclusive total for delivery when the refreshed cart includes VAT", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const fetch = wix([paid, fee], [{
      ...checkoutProduct,
      lineItemPrice: { amount: "11000" },
      totalPriceBeforeTax: { amount: "8620.69" },
      totalPriceAfterTax: { amount: "10000" },
    }, checkoutFee], true);
    const choose = vi.fn();
    await expect(createPricedCheckout(fetch, async () => created, { areas: [area], choose, unavailable: false }))
      .resolves.toEqual(created);
    expect(choose).not.toHaveBeenCalled();
  });

  it.each([false, true])("rejects an outdated delivery area in the refreshed cart when delivery is unavailable: %s", async (unavailable) => {
    const fetch = wix([paid, { ...fee, name: { original: "Delivery: Retired area" } }], []);
    const choose = vi.fn();
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(fetch, create, { areas: [area], choose, unavailable }))
      .rejects.toThrow("Choose a current delivery area");
    expect(choose).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it.each([false, true])("rejects an outdated delivery area in Wix checkout when delivery is unavailable: %s", async (unavailable) => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
    const fetch = wix([paid, fee], [checkoutProduct, {
      ...checkoutFee, productName: { original: "Delivery: Retired area" },
    }]);
    const create = vi.fn(async () => created);
    await expect(createPricedCheckout(fetch, create, { areas: [area], choose: vi.fn(), unavailable }))
      .rejects.toThrow("Delivery fee changed");
    expect(create).toHaveBeenCalledOnce();
  });

  it("keeps checkout available when delivery is unavailable and the cart has no delivery fee", async () => {
    expect(await createPricedCheckout(wix([paid], [checkoutProduct]), async () => created, {
      areas: [area], choose: vi.fn(), unavailable: true,
    })).toEqual(created);
  });

  it("holds checkout when Wix does not return its line items", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ cart: { lineItems: [paid] } }))
      .mockResolvedValueOnce(Response.json({ checkout: {} }));
    await expect(createPricedCheckout(fetch, async () => created)).rejects.toThrow("Wix did not return checkout items");
  });

  it("holds checkout when the storefront session cannot read the checkout", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ cart: { lineItems: [paid] } }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(createPricedCheckout(fetch, async () => created)).rejects.toThrow("Could not check the checkout prices");
  });

  it("holds checkout when the refreshed prices cannot be read", async () => {
    const create = vi.fn();
    for (const response of [new Response(null, { status: 503 }), Response.json({})]) {
      await expect(createPricedCheckout(async () => response, create)).rejects.toThrow();
    }
    expect(create).not.toHaveBeenCalled();
  });
});
