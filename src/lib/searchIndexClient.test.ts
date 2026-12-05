import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEARCH_INDEX_URL, forgetSearchIndex, loadSearchIndex } from "@/lib/searchIndexClient";

const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body }) as Response;

beforeEach(() => forgetSearchIndex());

describe("loadSearchIndex", () => {
  it("fetches the list once and reuses it, even when asked twice at the same time", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ products: [{ id: "a" }] }));
    const [one, two] = await Promise.all([loadSearchIndex(fetchImpl), loadSearchIndex(fetchImpl)]);
    expect(one).toEqual([{ id: "a" }]);
    expect(two).toBe(one);
    expect(await loadSearchIndex(fetchImpl)).toBe(one);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(SEARCH_INDEX_URL);
  });

  it("does not keep a failure, so trying again fetches again", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply({ error: "down" }, false)).mockResolvedValueOnce(reply({ products: [] }));
    await expect(loadSearchIndex(fetchImpl)).rejects.toThrow(/503/);
    await expect(loadSearchIndex(fetchImpl)).resolves.toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects an answer with no product list", async () => {
    await expect(loadSearchIndex(vi.fn().mockResolvedValue(reply({ nope: true })))).rejects.toThrow();
  });
});
