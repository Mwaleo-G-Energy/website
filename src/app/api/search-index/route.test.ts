import { describe, expect, it, vi } from "vitest";

const index = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/searchData", () => ({ getSearchIndex: index.get }));

import { GET } from "./route";

describe("GET /api/search-index", () => {
  it("sends the product list, which shared caches may keep for five minutes", async () => {
    index.get.mockResolvedValueOnce([{ id: "a" }]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ products: [{ id: "a" }] });
    expect(response.headers.get("cache-control")).toContain("s-maxage=300");
  });

  it("answers 503 and is never cached when the store cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    index.get.mockRejectedValueOnce(new Error("down"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).not.toHaveProperty("products");
    error.mockRestore();
  });
});
