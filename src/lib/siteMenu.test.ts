import { describe, expect, it } from "vitest";
import { drawerMenu } from "@/lib/siteMenu";

const cat = (slug: string, name = slug, visible?: boolean | null) => ({ name, slug, visible });

describe("the menu drawer", () => {
  it("lists the categories in the shop's order, whatever order the store sends them in", () => {
    const { links } = drawerMenu([cat("solar-panels"), cat("lithium-batteries"), cat("off-grid-inverters"), cat("gel-batteries"), cat("hybrid-inverters")]);
    expect(links.map((l) => l.slug)).toEqual(["off-grid-inverters", "hybrid-inverters", "lithium-batteries", "gel-batteries", "solar-panels"]);
  });

  it("puts a category the shop does not know after the known ones, in the store's order", () => {
    const { links } = drawerMenu([cat("cables"), cat("solar-panels"), cat("mounting-kits")]);
    expect(links.map((l) => l.slug)).toEqual(["solar-panels", "cables", "mounting-kits"]);
  });

  it("uses the store's address for a launch category, including a numbered one", () => {
    const { links } = drawerMenu([cat("gel-batteries-1", "Gel batteries"), cat("off-grid-inverters-1", "Off-grid inverters")]);
    expect(links).toEqual([
      { name: "Off-grid inverters", slug: "off-grid-inverters-1" },
      { name: "Gel batteries", slug: "gel-batteries-1" },
    ]);
  });

  it("does not make up categories the store did not send", () => {
    expect(drawerMenu([cat("solar-panels")]).links.map((l) => l.slug)).toEqual(["solar-panels"]);
    expect(drawerMenu([]).links).toEqual([]);
  });

  it("skips a category the store marks as hidden, and one with no name or address", () => {
    const { links } = drawerMenu([cat("solar-panels", "Solar panels", false), cat("", "No address"), cat("cables", ""), cat("gel-batteries", "Gel batteries", null)]);
    expect(links.map((l) => l.slug)).toEqual(["gel-batteries"]);
  });

  it("keeps the whole-shop category out of the list and takes the first page's name from it", () => {
    const { links, pages } = drawerMenu([cat("all-products", "All Products"), cat("solar-panels", "Solar panels")]);
    expect(links.map((l) => l.slug)).toEqual(["solar-panels"]);
    expect(pages[0]).toEqual({ name: "All Products", href: "/shop" });
  });

  it("calls the whole shop Shop when the store has no All Products category, and lists the deals after it", () => {
    expect(drawerMenu([]).pages).toEqual([
      { name: "Shop", href: "/shop" },
      { name: "Deals", href: "/deals" },
    ]);
  });

  it("holds nothing from the watch shop", () => {
    const text = JSON.stringify(drawerMenu([cat("solar-panels", "Solar panels")]));
    expect(text).not.toMatch(/watch|casio|gift|christmas|brands/i);
  });
});
