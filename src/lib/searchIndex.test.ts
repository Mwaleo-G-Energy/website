import { describe, expect, it, vi } from "vitest";
import { loadSearchProducts, toSearchProduct, type IndexedWixProduct } from "@/lib/searchIndex";
import { PRODUCTS_SEARCH_URL } from "@/lib/storeProducts";

const specs = (rows: string[]) => `<p>Intro.</p><h2>Specifications</h2><ul>${rows.map((r) => `<li><p>${r}</p></li>`).join("")}</ul>`;

const wix = (over: Partial<IndexedWixProduct>): IndexedWixProduct => ({
  id: "id-1",
  slug: "product",
  name: "Product",
  actualPriceRange: { minValue: { amount: "55000" }, maxValue: { amount: "55000" } },
  media: { main: { image: { url: "https://static.wixstatic.com/a.png" } }, itemsInfo: { items: [{}, { image: { url: "https://static.wixstatic.com/b.png" } }] } },
  inventory: { availabilityStatus: "IN_STOCK" },
  ...over,
});

describe("toSearchProduct", () => {
  it("keeps the card fields, without the second picture the search box never shows", () => {
    const p = toSearchProduct(wix({ name: "6 kW Off-Grid Inverter (IVEM6048-II)" }), new Map());
    expect(p).toMatchObject({ id: "id-1", slug: "product", priceLabel: "KES 55,000", stockStatus: "in_stock", imageUrl: "https://static.wixstatic.com/a.png", hoverImageUrl: null });
  });

  it("reads sizes from the name and the options", () => {
    const p = toSearchProduct(
      wix({ name: "8–12 kW Off-Grid Inverter (IVEM8~12048-II)", options: [{ name: "Capacity", choicesSettings: { choices: [{ name: "8 kW / 48 V" }, { name: "12 kW / 48 V" }] } }] }),
      new Map()
    );
    expect(p.facets).toEqual(expect.arrayContaining([
      { kind: "power", min: 8000, max: 12000 },
      { kind: "power", min: 8000, max: 8000 },
      { kind: "voltage", min: 48, max: 48 },
    ]));
    expect(p.specs).toEqual(["8–12 kW", "48 V"]);
  });

  it("reads a product's own size from its specifications, but not its limits", () => {
    const p = toSearchProduct(
      wix({
        name: "6 kW Off-Grid Inverter (IVEM6048-II)",
        plainDescription: specs(["Rated output: 6,000 VA / 6,000 W", "Nominal battery input: 48 V DC", "Maximum PV input: 7,500 W", "Maximum PV open-circuit voltage: 500 V", "Battery voltage range: 40–60 V"]),
      }),
      new Map()
    );
    expect(p.facets).toEqual([{ kind: "power", min: 6000, max: 6000 }, { kind: "voltage", min: 48, max: 48 }]);
    expect(p.specs).toEqual(["6 kW", "48 V"]);
  });

  it("prefers the sizes in the name over the specifications for the chips", () => {
    const p = toSearchProduct(wix({ name: "10 kWh LiFePO₄ Battery for 48 V Solar Storage (FLA48200)", plainDescription: specs(["Nominal Energy: 10kWh", "Nominal Voltage: 51.2V"]) }), new Map());
    expect(p.specs).toEqual(["10 kWh", "48 V"]);
    expect(p.facets).toContainEqual({ kind: "voltage", min: 51.2, max: 51.2 });
  });

  it("finds the phase in the name or the opening line", () => {
    expect(toSearchProduct(wix({ name: "20 kW Three-Phase Solar Kit" }), new Map()).phases).toEqual(["three"]);
    expect(toSearchProduct(wix({ name: "6 kW Inverter", plainDescription: "<p>A 6 kW single-phase off-grid inverter.</p><h2>Specifications</h2><ul><li><p>Rated output: 6,000 W</p></li></ul>" }), new Map()).phases).toEqual(["single"]);
    expect(toSearchProduct(wix({ name: "Battery" }), new Map()).phases).toEqual([]);
  });

  it("names the product's shop categories and leaves out store categories it does not know", () => {
    const p = toSearchProduct(wix({ allCategoriesInfo: { categories: [{ id: "all" }, { id: "lith" }, { id: "lith" }] } }), new Map([["lith", "Lithium batteries"]]));
    expect(p.categories).toEqual(["Lithium batteries"]);
  });
});

describe("loadSearchProducts", () => {
  const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

  it("asks for the descriptions and categories, follows the pages, and drops hidden products", async () => {
    const fetchLike = vi
      .fn()
      .mockResolvedValueOnce(reply({ products: [wix({ id: "a", slug: "a", name: "A" })], pagingMetadata: { cursors: { next: "c2" } } }))
      .mockResolvedValueOnce(reply({ products: [wix({ id: "b", slug: "b", name: "B", visible: false }), wix({ id: "c", slug: "c", name: "C" })], pagingMetadata: { cursors: {} } }));
    const products = await loadSearchProducts(fetchLike, new Map());
    expect(products.map((p) => p.id)).toEqual(["a", "c"]);
    expect(fetchLike).toHaveBeenCalledTimes(2);
    expect(fetchLike.mock.calls[0][0]).toBe(PRODUCTS_SEARCH_URL);
    const first = JSON.parse(fetchLike.mock.calls[0][1].body);
    expect(first.fields).toEqual(expect.arrayContaining(["PLAIN_DESCRIPTION", "ALL_CATEGORIES_INFO"]));
    expect(JSON.parse(fetchLike.mock.calls[1][1].body).search.cursorPaging.cursor).toBe("c2");
  });

  it("throws when the store does not answer, so a failure is never mistaken for an empty shop", async () => {
    await expect(loadSearchProducts(vi.fn().mockResolvedValue(reply({ message: "down" }, false)), new Map())).rejects.toThrow(/500/);
    await expect(loadSearchProducts(vi.fn().mockResolvedValue(reply({})), new Map())).rejects.toThrow();
  });
});
