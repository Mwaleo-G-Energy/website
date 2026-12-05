import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MobileCartLink from "@/components/MobileCartLink";

describe("MobileCartLink", () => {
  it("links to the cart, labelled for screen readers", () => {
    const html = renderToStaticMarkup(<MobileCartLink />);
    expect(html).toContain('href="/cart"');
    expect(html).toContain('aria-label="Cart"');
  });

  it("turns the icon light in the dark theme, except on a header that stays white", () => {
    expect(renderToStaticMarkup(<MobileCartLink />)).toContain("dark:invert");
    expect(renderToStaticMarkup(<MobileCartLink invertInDark={false} />)).not.toContain("dark:invert");
  });
});
