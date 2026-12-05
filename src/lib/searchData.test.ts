import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@wix/sdk", () => ({ createClient: () => ({ fetchWithAuth: vi.fn() }), OAuthStrategy: () => ({}) }));
const index = vi.hoisted(() => ({ load: vi.fn(async () => []) }));
vi.mock("@/lib/searchIndex", () => ({ loadSearchProducts: index.load }));
const categories = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/categoryPages", async (original) => ({ ...(await original<object>()), loadCategoryPages: categories.load }));

import { buildSearchIndex, categoryNamesFor } from "@/lib/searchData";

const category = (id: string, slug: string, name: string) => ({ id, slug, name, description: "", seoTitle: null, seoDescription: null });

describe("categoryNamesFor", () => {
  it("names the shop's own categories, including ones Wix gave a numbered address, and leaves out the rest", () => {
    const names = categoryNamesFor([
      category("1", "off-grid-inverters-1", "Off-grid inverters"),
      category("2", "solar-kits", "Solar kits"),
      category("3", "featured", "Featured"),
      category("4", "all-products", "All Products"),
    ]);
    expect(Array.from(names.entries())).toEqual([["1", "Off-grid inverters"], ["2", "Solar kits"]]);
  });
});

describe("buildSearchIndex", () => {
  it("indexes the products with their category names", async () => {
    categories.load.mockResolvedValueOnce([category("1", "solar-kits", "Solar kits")]);
    await buildSearchIndex(vi.fn());
    expect(index.load).toHaveBeenLastCalledWith(expect.any(Function), new Map([["1", "Solar kits"]]));
  });

  it("still indexes the products when the categories cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    categories.load.mockRejectedValueOnce(new Error("down"));
    await buildSearchIndex(vi.fn());
    expect(index.load).toHaveBeenLastCalledWith(expect.any(Function), new Map());
    error.mockRestore();
  });
});
