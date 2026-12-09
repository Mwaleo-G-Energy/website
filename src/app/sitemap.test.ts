import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  pages: [] as { items: { slug?: string; lastUpdated?: string }[] }[],
  fail: false,
  pageFail: false,
  categories: [] as { id: string; name: string; slug: string }[],
  categoriesFail: false,
  emptyCategoryIds: [] as string[],
  productCheckFails: false,
  onSale: false,
}));

vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => {
    const result = (index: number): unknown => ({
      items: state.pages[index]?.items ?? [],
      hasNext: () => index + 1 < state.pages.length,
      next: async () => {
        if (state.pageFail) throw new Error("Wix later page failed");
        return result(index + 1);
      },
    });
    return {
      fetchWithAuth: async (url: string, init?: RequestInit) => {
        if (url.includes("/stores/v3/products/search")) {
          if (state.productCheckFails) return new Response("{}", { status: 500 });
          const asked = String(init?.body ?? "");
          if (asked.includes("compareAtPriceRange")) {
            const sale = { id: "s", name: "Sale", slug: "sale", actualPriceRange: { minValue: { amount: "3500.00" } }, compareAtPriceRange: { minValue: { amount: "5000.00" } } };
            return new Response(JSON.stringify({ products: state.onSale ? [sale] : [] }), { status: 200 });
          }
          const empty = state.emptyCategoryIds.some((id) => asked.includes(id));
          return new Response(JSON.stringify({ products: empty ? [] : [{ id: "p" }] }), { status: 200 });
        }
        if (state.categoriesFail) return new Response("{}", { status: 500 });
        return new Response(JSON.stringify({ categories: state.categories }), { status: 200 });
      },
      products: {
        queryProducts: () => ({
          limit: () => ({
            find: async () => {
              if (state.fail) throw new Error("wix down");
              return result(0);
            },
          }),
        }),
      },
    };
  },
}));

import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site";

describe("sitemap", () => {
  beforeEach(() => {
    state.fail = false;
    state.pageFail = false;
    state.pages = [];
    state.categories = [];
    state.categoriesFail = false;
    state.emptyCategoryIds = [];
    state.productCheckFails = false;
    state.onSale = false;
  });

  it("lists the main pages on the www address", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual(expect.arrayContaining([SITE_URL, `${SITE_URL}/shop`, `${SITE_URL}/contact`]));
    expect(urls.every((url) => url.startsWith(SITE_URL))).toBe(true);
    expect(urls).not.toContain(`${SITE_URL}/google-feed.xml`);
  });

  it("allows the product feed in robots without listing it as a sitemap", () => {
    const policy = robots();
    expect(policy.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    const rules = policy.rules as { allow: string; disallow: string[] }[];
    expect(rules[0].allow).toBe("/");
    expect(rules[0].disallow.some(path => "/google-feed.xml".startsWith(path))).toBe(false);
  });

  it("lists the deals page only while something is on sale, or when the store cannot say", async () => {
    expect((await sitemap()).map((entry) => entry.url)).not.toContain(`${SITE_URL}/deals`);
    state.onSale = true;
    expect((await sitemap()).map((entry) => entry.url)).toContain(`${SITE_URL}/deals`);
    state.onSale = false;
    state.productCheckFails = true;
    expect((await sitemap()).map((entry) => entry.url)).toContain(`${SITE_URL}/deals`);
  });

  it("gives no made-up modified date to the fixed and category pages", async () => {
    state.categories = [{ id: "c1", name: "Solar kits", slug: "solar-kits" }];
    const entries = await sitemap();
    for (const entry of entries.filter((item) => item.url === SITE_URL || item.url.startsWith(`${SITE_URL}/shop`) || item.url.endsWith("/contact"))) {
      expect(entry.lastModified).toBeUndefined();
    }
    expect(entries.some((item) => item.url === `${SITE_URL}/shop/solar-kits`)).toBe(true);
  });

  it("lists every product, across all pages of results, and skips any without a slug", async () => {
    state.pages = [
      { items: [{ slug: "a", lastUpdated: "2026-10-01T00:00:00Z" }, { slug: "" }] },
      { items: [{ slug: "b" }, { slug: "c" }] },
    ];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual(expect.arrayContaining([`${SITE_URL}/a`, `${SITE_URL}/b`, `${SITE_URL}/c`]));
    expect(urls).not.toContain(`${SITE_URL}/`);
    expect(urls.filter((u) => u === SITE_URL)).toHaveLength(1);
  });

  it("does not list the same address twice", async () => {
    state.pages = [{ items: [{ slug: "a" }, { slug: "a" }] }];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls.filter((u) => u === `${SITE_URL}/a`)).toHaveLength(1);
  });

  it("keeps product URLs already read when a later product page fails", async () => {
    state.pages = [{ items: [{ slug: "already-read" }] }, { items: [{ slug: "not-read" }] }];
    state.pageFail = true;
    const urls = (await sitemap()).map(entry => entry.url);
    expect(urls).toContain(`${SITE_URL}/already-read`);
    expect(urls).not.toContain(`${SITE_URL}/not-read`);
  });

  it("lists a page for each category the store shows, at its own address", async () => {
    state.categories = [
      { id: "1", name: "Solar panels", slug: "solar-panels" },
      { id: "2", name: "Lithium batteries", slug: "lithium-batteries" },
    ];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual(expect.arrayContaining([`${SITE_URL}/shop/solar-panels`, `${SITE_URL}/shop/lithium-batteries`]));
  });

  it("keeps a category with no products out of the sitemap until it has some", async () => {
    state.categories = [
      { id: "stocked-id", name: "Off-grid inverters", slug: "off-grid-inverters-1" },
      { id: "empty-id", name: "Solar kits", slug: "solar-kits" },
    ];
    state.emptyCategoryIds = ["empty-id"];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain(`${SITE_URL}/shop/off-grid-inverters-1`);
    expect(urls).not.toContain(`${SITE_URL}/shop/solar-kits`);
  });

  it("lists the categories anyway when the store cannot say whether they have products", async () => {
    state.categories = [{ id: "a", name: "Solar kits", slug: "solar-kits" }];
    state.productCheckFails = true;
    expect((await sitemap()).map((entry) => entry.url)).toContain(`${SITE_URL}/shop/solar-kits`);
  });

  it("does not list the store's own All Products category, which is the plain shop already listed", async () => {
    state.categories = [{ id: "1", name: "All Products", slug: "all-products" }];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).not.toContain(`${SITE_URL}/shop/all-products`);
    expect(urls.filter((u) => u === `${SITE_URL}/shop`)).toHaveLength(1);
  });

  it("still lists the main pages and the products when the categories cannot be read", async () => {
    state.categoriesFail = true;
    state.pages = [{ items: [{ slug: "a" }] }];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual(expect.arrayContaining([`${SITE_URL}/shop`, `${SITE_URL}/a`]));
  });

  it("still lists the main pages when the products cannot be read", async () => {
    state.fail = true;
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain(`${SITE_URL}/shop`);
  });
});

describe("robots", () => {
  it("points to the sitemap on the www address and keeps private pages out", () => {
    const result = robots();
    expect(result.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/login", "/profile", "/orders/", "/cart", "/success"]));
  });
});
