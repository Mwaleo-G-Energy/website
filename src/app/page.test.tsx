import { Children, isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/wixClientServer", () => ({ wixClientServer: vi.fn() }));
import HomePage from "./page";
import { SearchButton } from "@/components/SearchBar";
import MobileCartLink from "@/components/MobileCartLink";

const linksIn = (node: ReactNode): Array<{ href: string; label: ReactNode }> => {
  if (!isValidElement<{ href?: string; children?: ReactNode }>(node)) return [];
  return [
    ...(node.props.href ? [{ href: node.props.href, label: node.props.children }] : []),
    ...Children.toArray(node.props.children).flatMap(linksIn),
  ];
};

describe("homepage category navigation", () => {
  it("points both desktop and mobile header category links at the category pages, so those pages keep their main links", () => {
    const links = linksIn(HomePage({ searchParams: { min: "30000", sort: "asc price", cat: "solar-kits" } }));
    for (const [label, slug] of [["Inverters", "off-grid-inverters"], ["Batteries", "lithium-batteries"], ["Solar kits", "solar-kits"]]) {
      const matching = links.filter((link) => link.label === label);
      expect(matching).toHaveLength(2);
      for (const link of matching) expect(link.href).toBe(`/shop/${slug}`);
    }
  });

  it("carries a search button from tablet width up and, on phones, the cart once it has items, since the site header is hidden on the homepage", () => {
    const all = (node: ReactNode): Array<{ type: unknown; props: Record<string, unknown> }> => {
      if (!isValidElement<Record<string, unknown>>(node)) return [];
      return [{ type: node.type, props: node.props }, ...Children.toArray(node.props.children as ReactNode).flatMap(all)];
    };
    const elements = all(HomePage({}));
    const search = elements.find((e) => e.type === SearchButton);
    expect(search?.props.className).toBe("max-md:hidden");
    const cart = elements.find((e) => e.type === MobileCartLink);
    expect(cart?.props.invertInDark).toBe(false);
    expect(cart?.props.hideWhenEmpty).toBe(true);
    const wrapper = elements.find((e) => e.type === "span" && all(e.props.children as ReactNode).some((c) => c.type === MobileCartLink));
    expect(wrapper?.props.className).toBe("md:hidden");
  });
});
