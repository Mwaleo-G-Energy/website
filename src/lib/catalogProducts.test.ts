import { describe, expect, it, vi } from "vitest";
import { catalogProducts, withProductVariants } from "./catalogProducts";

describe("catalogue products", () => {
  it("reads all pages, deduplicates slugs and excludes hidden products and missing slugs", async () => {
    const page = (index: number): any => ({
      items: index === 0 ? [{ slug: "one" }, { slug: "" }, { slug: "hidden", visible: false }] : [{ slug: "one" }, { slug: `page-${index}` }],
      hasNext: () => index < 21,
      next: async () => page(index + 1),
    });
    const limit = vi.fn(() => ({ find: async () => page(0) }));
    expect(await catalogProducts({ queryProducts: () => ({ limit }) })).toHaveLength(22);
    expect(limit).toHaveBeenCalledWith(100);
  });

  it("propagates failures on a later page instead of returning a partial list", async () => {
    await expect(catalogProducts({ queryProducts: () => ({ limit: () => ({ find: async () => ({
      items: [{ slug: "one" }], hasNext: () => true, next: async () => { throw new Error("Wix down"); },
    }) }) }) })).rejects.toThrow("Wix down");
  });
});

describe("complete variant prices", () => {
  const product = { _id: "p", productOptions: [{ name: "Power" }] };
  it("reads all variants and marks the completed result", async () => {
    const queryProductVariants = vi.fn()
      .mockResolvedValueOnce({ variants: [{ _id: "one" }], totalCount: 2 })
      .mockResolvedValueOnce({ variants: [{ _id: "two" }], totalCount: 2 });
    const result = await withProductVariants({ queryProductVariants }, product);
    expect(result.completeVariantPrices).toBe(true);
    expect(result.variants).toHaveLength(2);
    expect(queryProductVariants).toHaveBeenLastCalledWith("p", { paging: { limit: 100, offset: 1 } });
  });
  it("rejects missing, repeated and incomplete variant pages", async () => {
    for (const second of [{}, { variants: [{ _id: "one" }], totalResults: 2 }, { variants: [], totalResults: 2 }]) {
      const queryProductVariants = vi.fn().mockResolvedValueOnce({ variants: [{ _id: "one" }], totalResults: 2 }).mockResolvedValueOnce(second);
      await expect(withProductVariants({ queryProductVariants }, product)).rejects.toThrow();
    }
  });
});
