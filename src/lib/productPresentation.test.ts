import { describe, expect, it } from "vitest";
import { openingPriceData, productPresentation } from "./productPresentation";

const variant = (_id: string, price?: number, visible = true) => ({ _id, variant: { visible, priceData: { price } } });
const base = { name: "Inverter", priceData: { price: 100 }, stock: { inStock: true }, productOptions: [{ name: "Power" }] };

describe("the product's opening offer", () => {
  it("uses the base price for products without managed options", () => {
    expect(openingPriceData({ ...base, manageVariants: false })).toEqual(base.priceData);
    expect(openingPriceData({ ...base, productOptions: [] })).toEqual(base.priceData);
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
});
