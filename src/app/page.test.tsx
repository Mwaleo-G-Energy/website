import { Children, isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/wixClientServer", () => ({ wixClientServer: vi.fn() }));
import HomePage from "./page";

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
});
