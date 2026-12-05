// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import MobileCartLink from "@/components/MobileCartLink";
import { useCartStore } from "@/hooks/useCartStore";

afterEach(() => useCartStore.setState({ counter: 0 }));

const mount = async (ui: React.ReactElement) => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(ui));
  return { container, unmount: () => act(async () => root.unmount()) };
};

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

  it("can stay hidden until something is in the cart, then shows with the count", async () => {
    const view = await mount(<MobileCartLink hideWhenEmpty />);
    expect(view.container.querySelector("a")).toBeNull();
    await act(async () => useCartStore.setState({ counter: 2 }));
    expect(view.container.querySelector("a")?.getAttribute("aria-label")).toBe("Cart, 2 items");
    await view.unmount();
  });

  it("shows by default even when the cart is empty", async () => {
    const view = await mount(<MobileCartLink />);
    expect(view.container.querySelector('a[href="/cart"]')).not.toBeNull();
    await view.unmount();
  });
});
