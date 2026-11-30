import { describe, expect, it } from "vitest";
import {
  CATEGORIES_QUERY_URL,
  categoryDescription,
  categoryChips,
  categoryHref,
  categoryTitle,
  findCategory,
  hasFilters,
  legacyCategoryTarget,
  retiredCategoryTarget,
  storeSlugFor,
  loadCategoryPages,
  type CategoryPage,
} from "@/lib/categoryPages";

const wix = (over: Record<string, unknown> = {}) => ({ id: "c1", name: "Casio", slug: "casio-watches-kenya", description: "", ...over });
const seo = (title?: string, description?: string, extra: object[] = []) => ({
  seoData: {
    tags: [
      ...(title ? [{ type: "title", children: title, custom: false, disabled: false }] : []),
      ...(description ? [{ type: "meta", props: { name: "description", content: description }, children: "", custom: false, disabled: false }] : []),
      ...extra,
    ],
  },
});
const fetchOf = (categories: unknown[], status = 200) => {
  const calls: { url: string; body: unknown }[] = [];
  const fetchLike = async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify({ categories }), { status });
  };
  return { fetchLike, calls };
};

describe("the address of a category", () => {
  it("is /shop/<slug>, one page of its own with no question mark", () => {
    expect(categoryHref("gift-packages")).toBe("/shop/gift-packages");
    expect(categoryHref("casio-watches-kenya")).toBe("/shop/casio-watches-kenya");
  });

  it("is the plain shop for the store's own All Products category", () => {
    expect(categoryHref("all-products")).toBe("/shop");
  });
});

describe("loading the categories", () => {
  it("asks the store's category tree for the visible categories and keeps what a page needs", async () => {
    const { fetchLike, calls } = fetchOf([wix({ description: "Casio watches." }), wix({ id: "c2", name: "Curren", slug: "curren-watches-kenya" })]);
    const list = await loadCategoryPages(fetchLike);
    expect(calls[0].url).toBe(CATEGORIES_QUERY_URL);
    expect(calls[0].body).toMatchObject({ treeReference: { appNamespace: "@wix/stores", treeKey: null } });
    // The store sends a category's description only when it is asked for, and sends at most 1,000 categories a request.
    expect(calls[0].body).toMatchObject({ fields: ["DESCRIPTION"], query: { cursorPaging: { limit: 1000 } } });
    expect(JSON.stringify(calls[0].body)).not.toContain("returnNonVisibleCategories\":true");
    expect(list.map((c) => c.slug)).toEqual(["casio-watches-kenya", "curren-watches-kenya"]);
    expect(list[0]).toMatchObject({ id: "c1", name: "Casio", description: "Casio watches." });
  });

  it("reads the SEO title and description the shop wrote in the store", async () => {
    const { fetchLike } = fetchOf([wix(seo("Casio Watches Kenya | Men's & Ladies'", "Shop Casio in Kenya."))]);
    const [casio] = await loadCategoryPages(fetchLike);
    expect(casio.seoTitle).toBe("Casio Watches Kenya | Men's & Ladies'");
    expect(casio.seoDescription).toBe("Shop Casio in Kenya.");
  });

  it("ignores a disabled SEO tag and a category with no SEO data", async () => {
    const { fetchLike } = fetchOf([
      wix({ seoData: { tags: [{ type: "title", children: "Hidden title", disabled: true }] } }),
      wix({ id: "c2", slug: "b", name: "B" }),
    ]);
    const list = await loadCategoryPages(fetchLike);
    expect(list[0].seoTitle).toBeNull();
    expect(list[1].seoTitle).toBeNull();
    expect(list[1].seoDescription).toBeNull();
  });

  it("drops a category with no name, slug or id, so no page can be built without them", async () => {
    const { fetchLike } = fetchOf([wix({ slug: "" }), wix({ id: "" }), wix({ name: "" }), wix({ id: "ok", slug: "ok", name: "Ok" })]);
    expect((await loadCategoryPages(fetchLike)).map((c) => c.slug)).toEqual(["ok"]);
  });

  it("fails loudly when the store cannot be read, so a page does not pretend a category is missing", async () => {
    await expect(loadCategoryPages(fetchOf([], 500).fetchLike)).rejects.toThrow(/categor/i);
    const nonsense = async () => new Response("{}", { status: 200 });
    await expect(loadCategoryPages(nonsense)).rejects.toThrow(/categor/i);
  });
});

describe("a category page's title and description", () => {
  const base: CategoryPage = { id: "c1", name: "Gift Packages", slug: "gift-packages", description: "", seoTitle: null, seoDescription: null };

  it("takes the title the shop wrote for search engines, or else the category's name", () => {
    expect(categoryTitle({ ...base, seoTitle: "Gift Packages in Nairobi | Watch Fusion Kenya" })).toEqual({ absolute: "Gift Packages in Nairobi | Watch Fusion Kenya" });
    expect(categoryTitle(base)).toBe("Gift Packages");
  });

  it("takes the description the shop wrote for search engines, then the category's own description, then a plain one", () => {
    expect(categoryDescription({ ...base, seoDescription: "SEO text.", description: "Own text." })).toBe("SEO text.");
    expect(categoryDescription({ ...base, description: "Own text." })).toBe("Own text.");
    expect(categoryDescription(base)).toMatch(/Gift Packages/);
    expect(categoryDescription(base)).toMatch(/Mwaleo Green Energy/);
    expect(categoryDescription(base).length).toBeGreaterThan(40);
  });

  it("describes a launch category in its own words when the shop wrote nothing, at the plain or the numbered address", () => {
    const plain = categoryDescription({ ...base, name: "Off-grid inverters", slug: "off-grid-inverters" });
    const numbered = categoryDescription({ ...base, name: "Off-grid inverters", slug: "off-grid-inverters-1" });
    expect(plain).toContain("Inverter chargers for solar and backup power.");
    expect(plain).toMatch(/Mwaleo Green Energy/);
    expect(numbered).toBe(plain);
    expect(categoryDescription({ ...base, name: "Lithium batteries", slug: "lithium-batteries-1" })).not.toBe(plain);
  });

  it("keeps the shop's own words ahead of the launch description", () => {
    expect(categoryDescription({ ...base, slug: "off-grid-inverters-1", description: "Own text." })).toBe("Own text.");
    expect(categoryDescription({ ...base, slug: "off-grid-inverters-1", seoDescription: "SEO text." })).toBe("SEO text.");
  });

  it("finds a category by its slug and by nothing else", () => {
    const list = [base, { ...base, id: "c2", slug: "other", name: "Other" }];
    expect(findCategory(list, "other")?.id).toBe("c2");
    expect(findCategory(list, "missing")).toBeUndefined();
    expect(findCategory(list, "")).toBeUndefined();
  });
});

describe("the old ?cat= address", () => {
  it("goes to the category's own address", () => {
    expect(legacyCategoryTarget({ cat: "gents-watches" })).toBe("/shop/gents-watches");
  });

  it("keeps every other option the shopper had", () => {
    expect(legacyCategoryTarget({ cat: "gents-watches", sort: "asc price", min: "1000", page: "2" })).toBe(
      "/shop/gents-watches?sort=asc+price&min=1000&page=2"
    );
  });

  it("sends the store's All Products category to the plain shop, keeping the options", () => {
    expect(legacyCategoryTarget({ cat: "all-products" })).toBe("/shop");
    expect(legacyCategoryTarget({ cat: "all-products", name: "casio" })).toBe("/shop?name=casio");
  });

  it("is nothing at all when there is no cat option, so the plain shop is left alone", () => {
    expect(legacyCategoryTarget({})).toBeNull();
    expect(legacyCategoryTarget({ name: "casio" })).toBeNull();
  });

  it("takes the first of a repeated option, and an empty one means the plain shop", () => {
    expect(legacyCategoryTarget({ cat: ["a", "b"] })).toBe("/shop/a");
    expect(legacyCategoryTarget({ cat: "" })).toBe("/shop");
    expect(legacyCategoryTarget({ cat: "", name: "x" })).toBe("/shop?name=x");
  });

  it("can only ever lead to a page inside the shop: a slash, dots or an address in the option are encoded, not followed", () => {
    expect(legacyCategoryTarget({ cat: "../admin" })).toBe("/shop/..%2Fadmin");
    expect(legacyCategoryTarget({ cat: "https://evil.example" })).toBe("/shop/https%3A%2F%2Fevil.example");
    expect(legacyCategoryTarget({ cat: "//evil.example" })?.startsWith("/shop/")).toBe(true);
  });

  it("treats a dot or two dots as no category, so the address cannot climb out of /shop", () => {
    expect(legacyCategoryTarget({ cat: ".." })).toBe("/shop");
    expect(legacyCategoryTarget({ cat: "." })).toBe("/shop");
    expect(legacyCategoryTarget({ cat: "..", name: "x" })).toBe("/shop?name=x");
  });

  it("gives up on an absurdly long option instead of building an address from it", () => {
    expect(legacyCategoryTarget({ cat: "a".repeat(300) })).toBe("/shop");
  });
});

describe("categories the shop has taken down", () => {
  it("send Editor's Picks to the home page, where the customer favourites are, and the gift pages to Customizable Gifts", () => {
    expect(retiredCategoryTarget("featured")).toBe("/");
    expect(retiredCategoryTarget("gifts")).toBe("/shop/customizable-gifts");
    expect(retiredCategoryTarget("gift-packages")).toBe("/shop/customizable-gifts");
  });

  it("send nothing else: a made-up or a current category is not one of them", () => {
    expect(retiredCategoryTarget("no-such-thing")).toBeNull();
    expect(retiredCategoryTarget("casio-men")).toBeNull();
    expect(retiredCategoryTarget("")).toBeNull();
    expect(retiredCategoryTarget("constructor")).toBeNull();
    expect(retiredCategoryTarget("__proto__")).toBeNull();
  });
});

describe("a page with filters or a search", () => {
  it("is one that search engines should not list, so the plain category page is the one that ranks", () => {
    expect(hasFilters({ name: "casio" })).toBe(true);
    expect(hasFilters({ sort: "asc price" })).toBe(true);
    expect(hasFilters({ min: "1000" })).toBe(true);
    expect(hasFilters({ max: "9000" })).toBe(true);
    expect(hasFilters({ type: "physical" })).toBe(true);
  });

  it("is not a plain page number, or an empty option", () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ page: "2" })).toBe(false);
    expect(hasFilters({ name: "" })).toBe(false);
  });
});

const store = (slug: string, name = slug): CategoryPage => ({ id: slug, name, slug, description: "", seoTitle: null, seoDescription: null });

describe("the store's own address for a launch category", () => {
  it("is the launch address itself when the store uses it", () => {
    expect(storeSlugFor([store("off-grid-inverters")], "off-grid-inverters")).toBe("off-grid-inverters");
  });

  it("is the numbered address Wix gave the category when the plain one was taken", () => {
    expect(storeSlugFor([store("off-grid-inverters-1")], "off-grid-inverters")).toBe("off-grid-inverters-1");
  });

  it("prefers the plain address when the store has both", () => {
    expect(storeSlugFor([store("lithium-batteries-1"), store("lithium-batteries")], "lithium-batteries")).toBe("lithium-batteries");
  });

  it("is null when the store has no such category, and ignores look-alike names", () => {
    expect(storeSlugFor([], "solar-kits")).toBeNull();
    expect(storeSlugFor([store("solar-kits-pro"), store("solar-kits-1a")], "solar-kits")).toBeNull();
  });
});

describe("the category pills", () => {
  it("shows each launch category once, at the address the store uses", () => {
    const chips = categoryChips([store("off-grid-inverters-1", "Off-grid inverters"), store("lithium-batteries-1", "Lithium batteries")]);
    expect(chips.filter((c) => c.name === "Off-grid inverters")).toEqual([{ name: "Off-grid inverters", slug: "off-grid-inverters-1" }]);
    expect(chips.filter((c) => c.name === "Lithium batteries")).toEqual([{ name: "Lithium batteries", slug: "lithium-batteries-1" }]);
  });

  it("keeps the launch order and adds the store's other categories after them", () => {
    const chips = categoryChips([store("gel-batteries-1", "Gel batteries"), store("off-grid-inverters-1", "Off-grid inverters"), store("hybrid-inverters", "Hybrid inverters")]);
    expect(chips.map((c) => c.slug)).toEqual([
      "off-grid-inverters-1",
      "lithium-batteries",
      "solar-kits",
      "lead-acid-batteries",
      "solar-panels",
      "gel-batteries-1",
      "hybrid-inverters",
    ]);
  });

  it("leaves out the whole-shop category", () => {
    expect(categoryChips([store("all-products", "All Products")]).some((c) => c.slug === "all-products")).toBe(false);
  });
});
