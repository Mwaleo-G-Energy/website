import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BackToShop from "@/components/BackToShop";
import { readPlace, savePlace } from "@/lib/shopPlace";

describe("BackToShop", () => {
  it("restores a filtered homepage when the browser Back button is used", async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.history.replaceState({}, "", "/felicity-ivem6048-ii");
    savePlace(window.sessionStorage, { href: "/?cat=off-grid-inverters-1&min=30000", y: 1700, product: "/felicity-ivem6048-ii" });
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<BackToShop productPath="/felicity-ivem6048-ii" />));
    expect(container.textContent).toContain("Back to home");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/?cat=off-grid-inverters-1&min=30000");
    window.history.replaceState({}, "", "/?cat=off-grid-inverters-1&min=30000");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await act(async () => root.unmount());
    expect(readPlace(window.sessionStorage)).toMatchObject({ href: "/?cat=off-grid-inverters-1&min=30000", y: 1700, restore: true });
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });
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
// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
