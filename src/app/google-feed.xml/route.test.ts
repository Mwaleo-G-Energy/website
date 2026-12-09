import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ fail: "", calls: 0 }));
vi.mock("@wix/sdk", () => ({
  OAuthStrategy: vi.fn(() => ({})),
  createClient: () => {
    state.calls++;
    const page = (index: number): any => ({
      items: [{ _id: `id-${index}`, slug: `p-${index}`, name: "Inverter", productOptions: [{ name: "Power" }],
        priceData: { price: 100 }, media: { mainMedia: { image: { url: "https://example.test/a.jpg" } } } }],
      hasNext: () => index === 0,
      next: async () => { if (state.fail === "paging") throw new Error("Wix down"); return page(1); },
    });
    return {
      products: {
        queryProducts: () => ({ limit: () => ({ find: async () => {
          if (state.fail === "products") throw new Error("Wix down");
          return page(0);
        } }) }),
        queryProductVariants: async () => {
          if (state.fail === "variants") throw new Error("Wix down");
          return { variants: [{ _id: "v1", variant: { priceData: { price: 100 } } }] };
        },
      },
      fetchWithAuth: async () => new Response(JSON.stringify({ categories: [] }), { status: state.fail === "categories" ? 500 : 200 }),
    };
  },
}));
vi.mock("next/headers", () => ({ cookies: () => { throw new Error("Feed must not read request cookies"); } }));

import { GET, revalidate, dynamic } from "./route";

beforeEach(() => { state.fail = ""; state.calls = 0; vi.stubEnv("NEXT_PUBLIC_WIX_CLIENT_ID", "public-id"); });
afterEach(() => vi.unstubAllEnvs());

describe("public Google feed route", () => {
  it("returns all pages as XML without cookies and caches for one hour", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=3600");
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(revalidate).toBe(3600);
    expect(dynamic).toBe("force-dynamic");
    expect((await response.text()).match(/<item>/g)).toHaveLength(2);
  });

  it.each(["products", "paging", "categories", "variants"])("returns a blank uncached 503 when %s cannot be read", async fail => {
    state.fail = fail;
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it("fails closed when Wix is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_WIX_CLIENT_ID", "");
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    expect(state.calls).toBe(0);
  });
});
