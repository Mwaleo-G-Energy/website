import { describe, expect, it } from "vitest";
import { backTarget, clearRestore, isRestorable, markForRestore, parsePlace, readPlace, savePlace, type ShopPlace } from "@/lib/shopPlace";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
const place = (over: Partial<ShopPlace> = {}): ShopPlace => ({ href: "/shop/solar-panels?sort=asc+price&page=2", y: 840, product: "/felicity-ivem6048-ii", restore: false, ...over });

describe("parsePlace", () => {
  it("accepts a listing address inside the shop, with its search and filters", () => {
    for (const href of ["/", "/shop", "/shop/solar-panels", "/shop/solar-panels?sort=asc+price&page=2", "/shop?name=EM620W", "/shop?cat[]=solar|panels", "/deals"]) {
      expect(parsePlace(JSON.stringify(place({ href })))?.href).toBe(href);
    }
  });

  it("rejects an address that could lead anywhere else", () => {
    for (const href of ["//evil.example", "https://evil.example/shop", "javascript:alert(1)", "/cart", "/login", "/shopping", "/shop/../cart", "shop", "", "/\\evil.example"]) {
      expect(parsePlace(JSON.stringify(place({ href })))).toBeNull();
    }
  });

  it("allows encoded, bracketed and Unicode query values on supported listings", () => {
    for (const href of ["/shop?cat%5B%5D=panels", "/shop?name=%E6%96%B0%E8%83%BD%E6%BA%90", "/deals?sort=price%7Casc"]) {
      expect(parsePlace(JSON.stringify(place({ href })))?.href).toBe(href);
    }
  });

  it("rejects missing, broken or wrongly shaped saved data", () => {
    expect(parsePlace(null)).toBeNull();
    expect(parsePlace("")).toBeNull();
    expect(parsePlace("not json")).toBeNull();
    expect(parsePlace("[]")).toBeNull();
    expect(parsePlace(JSON.stringify({ href: "/shop" }))).toBeNull();
    expect(parsePlace(JSON.stringify(place({ y: -5 })))).toBeNull();
    expect(parsePlace(JSON.stringify({ ...place(), y: "840" }))).toBeNull();
    expect(parsePlace(JSON.stringify({ ...place(), product: "https://x.example/p" }))).toBeNull();
  });

  it("rejects an address that is too long to be a real one", () => {
    expect(parsePlace(JSON.stringify(place({ href: `/shop?name=${"a".repeat(3000)}` })))).toBeNull();
  });
});

describe("saving and reading the place", () => {
  it("keeps the last place and gives it back", () => {
    const store = memory();
    savePlace(store, { href: "/shop/gel-batteries-1", y: 300, product: "/g12v100ah" });
    expect(readPlace(store)).toEqual({ href: "/shop/gel-batteries-1", y: 300, product: "/g12v100ah", restore: false });
  });

  it("starts from nothing, and ignores damaged data", () => {
    const store = memory();
    expect(readPlace(store)).toBeNull();
    store.setItem("mwaleo-shop-place", "{oops");
    expect(readPlace(store)).toBeNull();
  });

  it("rounds the scroll position to a whole number", () => {
    const store = memory();
    savePlace(store, { href: "/shop", y: 312.7, product: "/p-1" });
    expect(readPlace(store)?.y).toBe(313);
  });

  it("does not break when the browser will not store anything", () => {
    const refusing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(() => savePlace(refusing, { href: "/shop", y: 0, product: "/p" })).not.toThrow();
    expect(readPlace(refusing)).toBeNull();
    expect(() => markForRestore(refusing)).not.toThrow();
  });

  it("marks the place to be restored, once the shopper chose to go back", () => {
    const store = memory();
    savePlace(store, { href: "/shop/solar-panels", y: 500, product: "/p-1" });
    markForRestore(store);
    expect(readPlace(store)?.restore).toBe(true);
  });

  it("does nothing when there is no place to mark", () => {
    const store = memory();
    markForRestore(store);
    expect(readPlace(store)).toBeNull();
  });
});

describe("clearRestore", () => {
  it("stops a place being restored a second time, and keeps the place itself", () => {
    const store = memory();
    savePlace(store, { href: "/shop/solar-panels", y: 500, product: "/p-1" });
    markForRestore(store);
    clearRestore(store);
    expect(readPlace(store)).toEqual({ href: "/shop/solar-panels", y: 500, product: "/p-1", restore: false });
  });

  it("does nothing when nothing is saved or the store refuses", () => {
    expect(() => clearRestore(memory())).not.toThrow();
    const refusing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(() => clearRestore(refusing)).not.toThrow();
  });
});

describe("backTarget", () => {
  it("goes back to the list the product was opened from, with its filters", () => {
    expect(backTarget(place(), "/felicity-ivem6048-ii")).toEqual({ href: "/shop/solar-panels?sort=asc+price&page=2", label: "Back to results" });
  });

  it("names the plain shop and the home page as such", () => {
    expect(backTarget(place({ href: "/shop" }), "/felicity-ivem6048-ii").label).toBe("Back to shop");
    expect(backTarget(place({ href: "/" }), "/felicity-ivem6048-ii").label).toBe("Back to home");
  });

  it("takes a shopper who opened the product directly to the main shop", () => {
    expect(backTarget(null, "/felicity-ivem6048-ii")).toEqual({ href: "/shop", label: "Back to shop" });
  });

  it("does not use a place saved for a different product", () => {
    expect(backTarget(place({ product: "/other-product" }), "/felicity-ivem6048-ii")).toEqual({ href: "/shop", label: "Back to shop" });
  });
});

describe("isRestorable", () => {
  it("is true only for a place the shopper chose to go back to, on the same address", () => {
    expect(isRestorable(place({ restore: true }), "/shop/solar-panels?sort=asc+price&page=2")).toBe(true);
    expect(isRestorable(place({ restore: false }), "/shop/solar-panels?sort=asc+price&page=2")).toBe(false);
    expect(isRestorable(place({ restore: true }), "/shop/gel-batteries-1?sort=asc+price&page=2")).toBe(false);
    expect(isRestorable(place({ restore: true }), "/shop/solar-panels")).toBe(false);
    expect(isRestorable(null, "/shop")).toBe(false);
  });

  it("matches the home page and an address with no search", () => {
    expect(isRestorable(place({ href: "/", restore: true }), "/")).toBe(true);
    expect(isRestorable(place({ href: "/shop", restore: true }), "/shop")).toBe(true);
  });
});
