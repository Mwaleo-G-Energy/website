import { describe, expect, it, vi } from "vitest";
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
  const paid = { pricing: { unitPrice: { amount: "5000" } } };
  const fee = { customLineItem: true, name: { original: "Delivery: CBD" }, pricing: { unitPrice: { amount: "0" } } };

  it.each([
    [],
    [fee],
    [paid, { pricing: { unitPrice: { amount: "0" } } }],
    [paid, {}],
    [{ pricing: { unitPrice: { amount: "10" }, priceUndetermined: true } }],
    [paid, { ...fee, customLineItem: false }],
  ])("blocks a cart that no longer has valid product prices", async (...items) => {
    const create = vi.fn();
    const fetch = vi.fn(async () => Response.json({ cart: { lineItems: items } }));
    expect(await createPricedCheckout(fetch, create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("rechecks with Wix before creating the checkout for a priced cart", async () => {
    const create = vi.fn(async () => ({ checkoutId: "checkout" }));
    const fetch = vi.fn(async () => Response.json({ cart: { lineItems: [paid, fee] } }));
    expect(await createPricedCheckout(fetch, create)).toEqual({ checkoutId: "checkout" });
    expect(fetch).toHaveBeenCalledWith("https://www.wixapis.com/ecom/v2/carts/current/refresh", expect.objectContaining({ method: "POST" }));
  });

  it("holds checkout when the refreshed prices cannot be read", async () => {
    const create = vi.fn();
    for (const response of [new Response(null, { status: 503 }), Response.json({})]) {
      await expect(createPricedCheckout(async () => response, create)).rejects.toThrow();
    }
    expect(create).not.toHaveBeenCalled();
  });
});
