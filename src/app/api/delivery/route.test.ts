import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  configured: true,
  rows: [{ _id: "r1", title: "UNEP / GIGIRI", road: "Limuru Road", price: 450 }] as unknown[],
  findOptions: [] as ({ consistentRead: boolean } | undefined)[],
  cartId: "cart-1" as string | null,
  adminCalls: [] as { path: string; method: string }[],
}));

vi.mock("@/lib/wixAdmin", () => ({
  adminConfigured: () => state.configured,
  adminFetch: async (path: string, init?: RequestInit) => {
    state.adminCalls.push({ path, method: init?.method ?? "GET" });
    return new Response(JSON.stringify({ cart: { id: "cart-1", lineItems: [] } }), { status: 200 });
  },
}));
vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => ({
    items: { query: () => ({ limit: () => ({ find: async (options?: { consistentRead: boolean }) => {
      state.findOptions.push(options);
      return { items: state.rows };
    } }) }) },
    currentCart: { getCurrentCart: async () => (state.cartId ? { _id: state.cartId } : null) },
  }),
}));

import { DELETE, GET, POST } from "@/app/api/delivery/route";

const req = (method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request("https://www.mwaleogreenenergy.co.ke/api/delivery", {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  state.configured = true;
  state.rows = [{ _id: "r1", title: "UNEP / GIGIRI", road: "Limuru Road", price: 450 }];
  state.cartId = `cart-${Math.random()}`;
  state.adminCalls = [];
  state.findOptions = [];
});

describe("GET /api/delivery", () => {
  it("lists the areas with their fees and says delivery is on", async () => {
    const json = await (await GET(req("GET"))).json();
    expect(json.enabled).toBe(true);
    expect(json.areas.map((a: { place: string }) => a.place)).toEqual(["Unep", "Gigiri"]);
  });

  it("says delivery is off, with no areas, when the server has no secret", async () => {
    state.configured = false;
    expect(await (await GET(req("GET"))).json()).toEqual({ enabled: false, areas: [] });
  });

  it("reads changed rates at checkout while the ordinary picker response is still cached", async () => {
    expect((await (await GET(req("GET"))).json()).areas[0].price).toBe(450);
    state.rows = [{ _id: "r1", title: "UNEP", road: "Limuru Road", price: 600 }];
    expect((await (await GET(req("GET"))).json()).areas[0].price).toBe(450);

    const request = new Request("https://www.mwaleogreenenergy.co.ke/api/delivery?checkout=1");
    const result = await GET(request);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(state.findOptions[state.findOptions.length - 1]).toEqual({ consistentRead: true });
    expect(await result.json()).toEqual({
      enabled: true,
      areas: [{ id: "r1:0", place: "Unep", road: "Limuru Road", price: 600 }],
    });
  });

  it("lets the answer be kept for a minute, so a price change shows soon without a call per visitor", async () => {
    expect((await GET(req("GET"))).headers.get("cache-control")).toMatch(/s-maxage=60/);
  });
});

describe("POST /api/delivery", () => {
  it("adds the chosen area's fee to the cart", async () => {
    const res = await POST(req("POST", { areaId: "r1:1" }));
    expect(res.status).toBe(200);
    expect((await res.json()).price).toBe(450);
    expect(state.adminCalls.some((c) => c.path.endsWith("/add-line-items"))).toBe(true);
  });

  it("prices the fee from the current rate even while the picker cache has the earlier price", async () => {
    expect((await (await GET(req("GET"))).json()).areas[0].price).toBe(450);
    state.rows = [{ _id: "r1", title: "UNEP / GIGIRI", road: "Limuru Road", price: 600 }];

    const res = await POST(req("POST", { areaId: "r1:1", areaName: "Delivery: Gigiri, Limuru Road" }));
    expect(res.status).toBe(200);
    expect((await res.json()).price).toBe(600);
    expect(state.findOptions[state.findOptions.length - 1]).toEqual({ consistentRead: true });
    expect(state.adminCalls.some((c) => c.path.endsWith("/add-line-items"))).toBe(true);
  });

  it("returns current choices when the selected area's slot now belongs to another area", async () => {
    await GET(req("GET"));
    state.rows = [{ _id: "r1", title: "UNEP / RUNDA", road: "Limuru Road", price: 600 }];

    const res = await POST(req("POST", { areaId: "r1:1", areaName: "Delivery: Gigiri, Limuru Road" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "Choose a current delivery area before checking out.",
      areas: [
        { id: "r1:0", place: "Unep", road: "Limuru Road", price: 600 },
        { id: "r1:1", place: "Runda", road: "Limuru Road", price: 600 },
      ],
    });
    expect(state.adminCalls).toEqual([]);
  });

  it("reports delivery unavailable if the shop removes all rates", async () => {
    await GET(req("GET"));
    state.rows = [];
    const res = await POST(req("POST", { areaId: "r1:1" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ unavailable: true });
    expect(state.adminCalls).toEqual([]);
  });

  it("refuses a body that is not JSON, and an unknown area", async () => {
    const bad = new Request("https://www.mwaleogreenenergy.co.ke/api/delivery", { method: "POST", body: "not json" });
    expect((await POST(bad)).status).toBe(400);
    expect((await POST(req("POST", { areaId: "nope" }))).status).toBe(404);
  });

  it("is off, without calling Wix, when the secret is missing", async () => {
    state.configured = false;
    const res = await POST(req("POST", { areaId: "r1:1" }));
    expect(res.status).toBe(503);
    expect(state.adminCalls).toEqual([]);
  });

  it("refuses a request that comes from another website", async () => {
    const res = await POST(req("POST", { areaId: "r1:1" }, { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(state.adminCalls).toEqual([]);
  });

  it("accepts a request from the shop's own address", async () => {
    const res = await POST(req("POST", { areaId: "r1:1" }, { origin: "https://www.mwaleogreenenergy.co.ke" }));
    expect(res.status).toBe(200);
  });
});

describe("rate limit", () => {
  it("stops one cart from asking for the fee again and again", async () => {
    let last = 200;
    for (let i = 0; i < 25; i++) last = (await POST(req("POST", { areaId: "r1:1" }))).status;
    expect(last).toBe(429);
  });
});

describe("DELETE /api/delivery", () => {
  it("takes the delivery line out, and refuses another website", async () => {
    expect((await DELETE(req("DELETE"))).status).toBe(200);
    expect((await DELETE(req("DELETE", undefined, { origin: "https://evil.example" }))).status).toBe(403);
  });
});
