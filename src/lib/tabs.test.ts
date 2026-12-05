import { describe, expect, it } from "vitest";
import { TABS, activeTab } from "@/lib/tabs";

describe("TABS", () => {
  it("are Home, Search, Shop and Contact, in that order, with no Cart tab (the cart is in the phone header)", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Home", "Search", "Shop", "Contact"]);
  });

  it("links to the search results, catalogue and contact page", () => {
    const href = (key: string) => TABS.find((t) => t.key === key)?.href;
    expect(href("search")).toBe("/search");
    expect(href("shop")).toBe("/shop");
    expect(href("contact")).toBe("/contact");
  });

  it("keep every tab inside the site, so no tab opens WhatsApp", () => {
    expect(TABS.every((t) => t.href.startsWith("/"))).toBe(true);
  });
});

describe("activeTab", () => {
  it("marks Home only on the homepage", () => {
    expect(activeTab("/")).toBe("home");
    expect(activeTab("/return-policy")).toBeNull();
  });

  it("marks Shop for the catalogue and its categories", () => {
    expect(activeTab("/shop")).toBe("shop");
    expect(activeTab("/shop/off-grid-inverters")).toBe("shop");
    expect(activeTab("/shopper-guide")).toBeNull();
    expect(activeTab("/list")).toBeNull();
  });

  it("marks Contact on the contact page", () => {
    expect(activeTab("/contact")).toBe("contact");
  });

  it("marks Search on the results page only", () => {
    expect(activeTab("/search")).toBe("search");
    expect(activeTab("/searchlight-panel")).toBeNull();
  });

  it("marks nothing on the cart page, which has no tab", () => {
    expect(activeTab("/cart")).toBeNull();
  });
});
