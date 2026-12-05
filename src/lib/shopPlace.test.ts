import { describe, expect, it } from "vitest";
import { backTarget, clearPlace, clearPlaceForListNavigation, clearPlaceForProduct, handleProductPageNavigation, isRestorable, isWebNavigationHref, listingHref, markForRestore, parsePlace, readPlace, savePlace, type ShopPlace } from "@/lib/shopPlace";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
const place = (over: Partial<ShopPlace> = {}): ShopPlace => ({ href: "/shop/solar-panels?sort=asc+price&page=2", y: 840, product: "/felicity-ivem6048-ii", restore: false, ...over });

describe("parsePlace", () => {
  it("accepts a listing address inside the shop, with its search and filters", () => {
    for (const href of ["/", "/shop", "/shop/solar-panels", "/shop/solar-panels?sort=asc+price&page=2", "/shop?name=EM620W", "/shop?cat[]=solar|panels", "/deals"]) {
      expect(parsePlace(JSON.stringify(place({ href })))).not.toBeNull();
    }
    expect(parsePlace(JSON.stringify(place({ href: "/shop/solar-panels?sort=asc+price&page=2" })))?.href).toBe(
      "/shop/solar-panels?page=2&sort=asc+price"
    );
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

describe("listingHref", () => {
  it("keeps homepage category and filter choices in the return address and names it Back to home", () => {
    const href = listingHref("/", { cat: "off-grid-inverters-1", min: "30000", sort: "asc price" });
    expect(href).toBe("/?cat=off-grid-inverters-1&min=30000&sort=asc+price");
    expect(backTarget(place({ href: href! }), "/felicity-ivem6048-ii")).toEqual({ href, label: "Back to home" });
  });
  it("encodes category paths and preserves filters", () => {
    expect(listingHref("/shop/新しいパネル", { type: ["panel", "battery"], q: "solar & storage" })).toBe(
      "/shop/%E6%96%B0%E3%81%97%E3%81%84%E3%83%91%E3%83%8D%E3%83%AB?q=solar+%26+storage&type=panel&type=battery"
    );
  });

  it("normalizes equivalent query strings before comparing the returned list", () => {
    const saved = place({ href: "/shop?q=solar+storage&type=panel&sort=price", restore: true });
    expect(isRestorable(saved, "/shop?sort=price&type=panel&q=solar%20storage")).toBe(true);
    expect(isRestorable(place({ href: "/shop?q", restore: true }), "/shop?q=")).toBe(true);
    expect(isRestorable(place({ restore: true }), "//outside.example/shop")).toBe(false);
  });

  it("skips saving a list address that is too large instead of throwing", () => {
    expect(listingHref("/shop", { q: "a".repeat(3000) })).toBeNull();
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

describe("clearPlaceForProduct", () => {
  it("clears only a saved place for the product opened in another tab", () => {
    const store = memory();
    savePlace(store, { href: "/shop", y: 300, product: "/p-1" });
    clearPlaceForProduct(store, "/p-2");
    expect(readPlace(store)?.product).toBe("/p-1");
    clearPlaceForProduct(store, "/p-1");
    expect(readPlace(store)).toBeNull();
  });
});

describe("clearPlaceForListNavigation", () => {
  it("keeps the place while opening a product", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 600, product: "/p-1" });
    clearPlaceForListNavigation(store, true);
    expect(readPlace(store)).toMatchObject({ href: "/shop?type=inverter", product: "/p-1" });
  });

  it("clears an abandoned product place when the shopper follows another list link", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 600, product: "/p-1" });
    clearPlaceForListNavigation(store, false);
    expect(readPlace(store)).toBeNull();
  });
});

describe("handleProductPageNavigation", () => {
  it("clears a saved list when the shopper leaves for a non-product page", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 650, product: "/p-1" });
    expect(handleProductPageNavigation(store, "/p-1", "/contact", false)).toBe(false);
    expect(readPlace(store)).toBeNull();
  });

  it("keeps the saved list when the shopper follows the product's return link", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 650, product: "/p-1" });
    expect(handleProductPageNavigation(store, "/p-1", "/shop?type=inverter", true)).toBe(true);
    expect(readPlace(store)?.href).toBe("/shop?type=inverter");
  });

  it("clears the saved list when another product link leaves the product page", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 650, product: "/p-1" });
    expect(handleProductPageNavigation(store, "/p-1", "/p-2", false)).toBe(false);
    expect(readPlace(store)).toBeNull();
  });

  it("keeps the list while following a same-page anchor", () => {
    const store = memory();
    savePlace(store, { href: "/shop?type=inverter", y: 650, product: "/p-1" });
    expect(handleProductPageNavigation(store, "/p-1", "/p-1#specs", false)).toBe(false);
    expect(readPlace(store)?.product).toBe("/p-1");
    handleProductPageNavigation(store, "/p-1", "/contact", false);
    expect(readPlace(store)).toBeNull();
  });
});

describe("isWebNavigationHref", () => {
  it("handles web links while leaving phone and email actions alone", () => {
    expect(isWebNavigationHref("/contact")).toBe(true);
    expect(isWebNavigationHref("https://mwaleogreenenergy.co.ke/shop")).toBe(true);
    expect(isWebNavigationHref("tel:+254717338060")).toBe(false);
    expect(isWebNavigationHref("mailto:shop@example.com")).toBe(false);
  });
});

describe("clearPlace", () => {
  it("removes a saved list after the shopper returns", () => {
    const store = memory();
    savePlace(store, { href: "/shop", y: 300, product: "/p-1" });
    clearPlace(store);
    expect(readPlace(store)).toBeNull();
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
