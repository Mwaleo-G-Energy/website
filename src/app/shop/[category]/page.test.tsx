import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const productList = vi.hoisted(() => vi.fn());
vi.mock("@/components/ProductList", () => ({
  default: (props: Record<string, unknown>) => {
    productList(props);
    return <div data-testid="product-list" />;
  },
}));
vi.mock("@/components/Filter", () => ({ default: () => <div data-testid="filter" /> }));

const store = vi.hoisted(() => ({ fail: false, emptyCategoryIds: [] as string[], counts: null as Record<string, number> | null }));
const categoriesList = [
  { id: "all", name: "All Products", slug: "all-products", description: "" },
  { id: "g", name: "Solar panels", slug: "solar-panels", description: "Solar modules for homes and businesses." },
  {
    id: "c",
    name: "Lithium batteries",
    slug: "lithium-batteries",
    description: "",
    seoData: {
      tags: [
        { type: "title", children: "Lithium batteries in Nairobi | Mwaleo Green Energy", disabled: false },
        { type: "meta", props: { name: "description", content: "Shop Felicity lithium batteries in Nairobi." }, disabled: false },
      ],
    },
  },
  { id: "p", name: "Mounting kits", slug: "mounting-kits", description: "" },
];
vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => ({
    fetchWithAuth: async (url: string, init?: RequestInit) => {
      if (store.fail && url.includes("/categories/")) return new Response("{}", { status: 500 });
      // Like the store, a category's description is sent only when the request asks for it.
      const body = String(init?.body ?? "");
      if (store.counts && body.includes("perCategory")) {
        const results = Object.entries(store.counts).map(([value, count]) => ({ value, count }));
        return new Response(JSON.stringify({ aggregationData: { results: [{ name: "perCategory", values: { results } }] } }), { status: 200 });
      }
      const asked = body.includes("DESCRIPTION");
      return url.includes("/categories/")
        ? new Response(JSON.stringify({ categories: categoriesList.map((c) => (asked ? c : { ...c, description: undefined })) }), { status: 200 })
        : new Response(JSON.stringify({ products: store.emptyCategoryIds.some((id) => String(init?.body ?? "").includes(id)) ? [] : [{ actualPriceRange: { minValue: { amount: "10" } } }, { actualPriceRange: { minValue: { amount: "6450" } } }] }), { status: 200 });
    },
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

import CategoryPage, { generateMetadata } from "@/app/shop/[category]/page";

const props = (category: string, params: Record<string, string> = {}) => ({ params: Promise.resolve({ category }), searchParams: Promise.resolve(params) });
const render = async (category: string, params: Record<string, string> = {}) => renderToStaticMarkup(await CategoryPage(props(category, params)));

describe("a category page", () => {
  it("is headed by the category's name and shows its description", async () => {
    const html = await render("solar-panels");
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Solar panels<\/h1>/);
    expect(html).toContain("Solar modules for homes and businesses.");
  });

  it("lists that category's products, with the filters above them", async () => {
    productList.mockClear();
    const html = await render("solar-panels", { sort: "asc price" });
    expect(productList).toHaveBeenCalledWith(expect.objectContaining({ categoryId: "g", searchParams: expect.objectContaining({ sort: "asc price" }) }));
    expect(html.indexOf('data-testid="filter"')).toBeLessThan(html.indexOf('data-testid="product-list"'));
  });

  it("marks its own pill as the page being viewed, and links every pill to a page of its own", async () => {
    const html = await render("mounting-kits");
    const pill = html.match(/<a [^>]*href="\/shop\/mounting-kits"[^>]*>/)?.[0] ?? "";
    expect(pill).toContain('aria-current="page"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/shop/lithium-batteries"');
    expect(html).not.toContain("?cat=");
    expect(html).not.toContain('href="/shop/all-products"');
  });

  it("is not found for a launch category the store does not have yet, instead of showing an empty page", async () => {
    productList.mockClear();
    await expect(render("solar-kits")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(productList).not.toHaveBeenCalled();
    expect((await generateMetadata(props("solar-kits"))).robots).toMatchObject({ index: false });
  });

  it("is not found when the store has no such category, so a made-up address gives a real 404", async () => {
    await expect(render("no-such-category")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sends the store's own All Products category to the plain shop", async () => {
    await expect(render("all-products")).rejects.toThrow("NEXT_REDIRECT /shop");
  });

  it("does not claim a category is missing when the store simply cannot be read", async () => {
    store.fail = true;
    try {
      await expect(render("solar-panels")).rejects.not.toThrow("NEXT_NOT_FOUND");
      await expect(render("solar-panels")).rejects.toThrow();
    } finally {
      store.fail = false;
    }
  });
});

describe("a category page's trail", () => {
  const trail = (html: string) => {
    const raw = html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)?.[1] ?? "";
    return JSON.parse(raw.replace(/&quot;/g, '"'));
  };

  it("says where it is: Home, Shop, then the category, for search engines", async () => {
    const ld = trail(await render("mounting-kits"));
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement.map((i: { name: string }) => i.name)).toEqual(["Home", "Shop", "Mounting kits"]);
    expect(ld.itemListElement[2].item).toBe("https://www.mwaleogreenenergy.co.ke/shop/mounting-kits");
  });
});

describe("a category page's metadata", () => {
  const meta = (category: string, params: Record<string, string> = {}) => generateMetadata(props(category, params));

  it("uses the title and description the shop wrote for it in the store", async () => {
    const m = await meta("lithium-batteries");
    expect(m.title).toEqual({ absolute: "Lithium batteries in Nairobi | Mwaleo Green Energy" });
    expect(m.description).toBe("Shop Felicity lithium batteries in Nairobi.");
  });

  it("falls back to the category's name and a plain description when the shop wrote none", async () => {
    const m = await meta("mounting-kits");
    expect(m.title).toBe("Mounting kits");
    expect(String(m.description)).toMatch(/Mounting kits/);
  });

  it("has one address of its own, the same in the page's tags and in link previews", async () => {
    const m = await meta("mounting-kits");
    expect(m.alternates?.canonical).toBe("/shop/mounting-kits");
    expect(m.openGraph).toMatchObject({ url: "/shop/mounting-kits" });
  });

  it("adds the site's name to a plain category name in its link preview title", async () => {
    const m = await meta("mounting-kits");
    expect(String((m.openGraph as { title?: unknown })?.title)).toMatch(/\| Mwaleo Green Energy$/);
  });

  it("keeps the share picture and the site's name in its link preview, which a page's own tags would otherwise replace", async () => {
    const m = await meta("mounting-kits");
    expect(m.openGraph).toMatchObject({
      type: "website",
      locale: "en_KE",
      siteName: "Mwaleo Green Energy",
      images: [{ url: "/share-image.png", width: 1200, height: 630 }],
    });
  });

  it("is left in the search results when plain or on a later page, and left out when it shows a search or filters", async () => {
    expect((await meta("mounting-kits")).robots).toBeUndefined();
    expect((await meta("mounting-kits", { page: "2" })).robots).toBeUndefined();
    expect((await meta("mounting-kits", { sort: "asc price" })).robots).toMatchObject({ index: false });
  });

  it("is kept out of search results for a category that does not exist", async () => {
    expect((await meta("no-such-category")).robots).toMatchObject({ index: false });
  });
});

describe("a launch category the store addresses with a number", () => {
  const added = [
    { id: "o", name: "Off-grid inverters", slug: "off-grid-inverters-1", description: "" },
    { id: "l", name: "Gel batteries", slug: "gel-batteries-1", description: "" },
  ];
  const withNumbered = async (run: () => Promise<void>) => {
    categoriesList.push(...added);
    try {
      await run();
    } finally {
      categoriesList.splice(categoriesList.length - added.length, added.length);
    }
  };

  it("sends the plain address to the store's address once", async () => {
    await withNumbered(async () => {
      await expect(CategoryPage(props("off-grid-inverters"))).rejects.toThrow("NEXT_REDIRECT /shop/off-grid-inverters-1");
    });
  });

  it("shows one pill for each, and the real page lists its products", async () => {
    await withNumbered(async () => {
      productList.mockClear();
      const html = await render("off-grid-inverters-1");
      expect(html.match(/>Off-grid inverters</g)?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(html).not.toContain('href="/shop/off-grid-inverters"');
      expect(html).toContain('href="/shop/gel-batteries-1"');
      expect(html).not.toContain('href="/shop/gel-batteries"');
      expect(productList).toHaveBeenCalledWith(expect.objectContaining({ categoryId: "o" }));
    });
  });
});

describe("a category page with no products", () => {
  const emptyCategory = { id: "empty-id", name: "Solar kits", slug: "solar-kits-1", description: "" };

  it("is kept out of search results until it has products", async () => {
    categoriesList.push(emptyCategory);
    store.emptyCategoryIds = ["empty-id"];
    try {
      expect(await generateMetadata(props("solar-kits-1"))).toMatchObject({ robots: { index: false, follow: true } });
    } finally {
      store.emptyCategoryIds = [];
      categoriesList.splice(categoriesList.indexOf(emptyCategory), 1);
    }
  });

  it("is searchable once it has products", async () => {
    categoriesList.push(emptyCategory);
    try {
      const metadata = await generateMetadata(props("solar-kits-1"));
      expect(metadata.robots).toBeUndefined();
    } finally {
      categoriesList.splice(categoriesList.indexOf(emptyCategory), 1);
    }
  });

  it("stays searchable when the store cannot say whether it has products", async () => {
    store.fail = true;
    try {
      expect((await generateMetadata(props("solar-panels"))).robots).toBeUndefined();
    } finally {
      store.fail = false;
    }
  });
});

describe("the category tabs and the store's product counts", () => {
  it("leaves a category with no products out of the tabs", async () => {
    store.counts = { g: 5 };
    try {
      const html = await render("solar-panels");
      expect(html).toContain('href="/shop/solar-panels"');
      expect(html).not.toContain('href="/shop/lithium-batteries"');
      expect(html).not.toContain('href="/shop/mounting-kits"');
    } finally {
      store.counts = null;
    }
  });

  it("keeps the empty category being viewed in the tabs, marked as the current page", async () => {
    store.counts = { g: 5 };
    try {
      const html = await render("lithium-batteries");
      const pill = html.match(/<a [^>]*href="\/shop\/lithium-batteries"[^>]*>/)?.[0] ?? "";
      expect(pill).toContain('aria-current="page"');
    } finally {
      store.counts = null;
    }
  });

  it("shows every category when the store gives no counts", async () => {
    const html = await render("solar-panels");
    expect(html).toContain('href="/shop/lithium-batteries"');
    expect(html).toContain('href="/shop/mounting-kits"');
  });
});

