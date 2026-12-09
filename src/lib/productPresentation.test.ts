import { describe, expect, it } from "vitest";
import { openingPriceData, productPresentation } from "./productPresentation";

const variant = (_id: string, price?: number, visible = true) => ({ _id, variant: { visible, priceData: { price } }, stock: { inStock: true } });
const base = { name: "Inverter", priceData: { price: 100 }, stock: { inStock: true }, productOptions: [{ name: "Power" }] };

describe("the product's opening offer", () => {
  it("uses the base price for products without managed options", () => {
    expect(openingPriceData({ ...base, manageVariants: false })).toEqual(base.priceData);
    expect(openingPriceData({ ...base, productOptions: [] })).toEqual(base.priceData);
  });
  it("gives tracked quantities priority over the stock flag, as the simple product page does", () => {
    expect(productPresentation({ ...base, productOptions: [], stock: { quantity: 0, inStock: true } }, "inverter").inStock).toBe(false);
    expect(productPresentation({ ...base, productOptions: [], stock: { quantity: 2, inStock: false } }, "inverter").inStock).toBe(true);
  });
  it("takes the lowest visible priced variant and represents varying prices as a range", () => {
    const product = { ...base, completeVariantPrices: true, variants: [variant("a", 250), variant("b", 200), variant("hidden", 1, false)] };
    expect(openingPriceData(product)?.price).toBe(200);
    expect(productPresentation(product, "inverter")).toMatchObject({ price: null, priceRange: { low: 200, high: 250, count: 2 }, inStock: true });
  });
  it("uses a single offer for identically priced options even when the product's summary is stale", () => {
    expect(productPresentation({ ...base, completeVariantPrices: true, variants: [variant("a", 200), variant("b", 200)] }, "inverter")).toMatchObject({ price: 200, priceRange: null });
  });
  it("advertises no opening price while any option price is unknown", () => {
    expect(openingPriceData({ ...base, variants: [variant("a", 100)] })).toBeUndefined();
    expect(openingPriceData({ ...base, completeVariantPrices: true, variants: [variant("a", 100), variant("b")] })).toBeUndefined();
  });

  it("opens at an available option instead of a cheaper sold-out choice", () => {
    const product = { ...base, completeVariantPrices: true, variants: [
      { ...variant("cheap", 100), stock: { inStock: true, quantity: 0 } }, variant("available", 200), variant("larger", 300),
    ] };
    expect(openingPriceData(product)?.price).toBe(200);
    expect(productPresentation(product, "inverter")).toMatchObject({ priceRange: { low: 200, high: 300, count: 2 }, inStock: true });
  });

  it("keeps a price but marks the range sold out when every visible choice is unavailable", () => {
    const product = { ...base, completeVariantPrices: true, variants: [
      { ...variant("cheap", 100), stock: { inStock: true, quantity: 0 } },
      { ...variant("large", 200), stock: { inStock: false } },
      variant("hidden", 50, false),
    ] };
    expect(openingPriceData(product)?.price).toBe(100);
    expect(productPresentation(product, "inverter")).toMatchObject({ priceRange: { low: 100, high: 200 }, inStock: false });
  });
});
