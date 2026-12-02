import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BackToShop from "@/components/BackToShop";

describe("BackToShop", () => {
  const html = renderToStaticMarkup(<BackToShop productPath="/felicity-ivem6048-ii" />);

  it("is a link to the main shop until the page knows where the shopper came from, so it works without scripts", () => {
    expect(html).toMatch(/<a [^>]*href="\/shop"/);
    expect(html).toContain("Back to shop");
  });

  it("is big enough to tap on a phone", () => {
    expect(html).toMatch(/min-h-11/);
  });

  it("has a chevron that screen readers skip", () => {
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("uses theme colours, so the dark theme flips them, and no pink", () => {
    expect(html).not.toMatch(/pink|rose|fuchsia|dark:text-gray/);
    expect(html).toContain("text-gray-800");
  });
});
