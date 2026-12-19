// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ addItem: vi.fn(async () => true), isLoading: false, error: null as string | null, push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useCartStore", () => ({ useCartStore: () => state }));

import Add from "@/components/Add";

const render = (stockNumber: number) => renderToStaticMarkup(<Add productId="p" variantId="v" stockNumber={stockNumber} price={300} />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

beforeEach(() => {
  state.addItem.mockReset().mockResolvedValue(true);
  state.push.mockClear();
  state.error = null;
});

describe("Add (quantity row)", () => {
  it("puts the quantity stepper and the Add to Cart button on one row, lined up in the middle, with the button taking the rest of the width", () => {
    const html = render(5);
    const row = html.match(/<div class="([^"]*)"[^>]*><div class="[^"]*bg-brand-cream/)?.[1].split(" ") ?? [];
    expect(row).toContain("flex");
    expect(row).toContain("items-center");
    expect(html).toMatch(/<button[^>]*class="[^"]*\bflex-1\b[^"]*"[^>]*>Add to Cart</);
  });

  it("gives the stepper buttons names for screen readers and a size that is easy to tap", () => {
    const html = render(5);
    expect(html).toContain('aria-label="Decrease quantity"');
    expect(html).toContain('aria-label="Increase quantity"');
    expect(html).toMatch(/aria-label="Increase quantity"[^>]*class="[^"]*\bw-10\b/);
  });

  it("never says 9999 items are left: that number only means the quantity is not tracked", () => {
    const t = text(render(9999));
    expect(t).not.toContain("9999");
    expect(t).toContain("In stock");
    expect(t).not.toMatch(/Only/);
  });

  it("says how many are left only when few are", () => {
    expect(text(render(3))).toContain("Only 3 left");
    expect(text(render(12))).toContain("Only 12 left");
    expect(text(render(150))).toContain("In stock");
  });

  it("keeps stock visible and hides the purchase controls for quote-only products", () => {
    const html = renderToStaticMarkup(<Add productId="p" variantId="v" stockNumber={8} price={null} />);
    expect(text(html)).toContain("8 left");
    expect(html).not.toContain("<button");
  });

  it("says when the product is sold out, and disables the button", () => {
    const html = render(0);
    expect(text(html)).toContain("Out of stock");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add to Cart</);
  });

  it("puts the stock note on the heading line, to the right of Choose a Quantity, so the buttons below never move", () => {
    const html = render(3);
    const heading = html.match(/<div class="[^"]*justify-between[^"]*"><h4[^>]*>Choose a Quantity<\/h4>([\s\S]*?)<\/div>/)?.[1] ?? "";
    expect(text(heading)).toContain("Only 3 left");
    expect(html.indexOf("Only ")).toBeLessThan(html.indexOf("Add to Cart"));
    expect(html).not.toContain("<br");
  });

  it("is the same height whatever the stock says, with the note on one line", () => {
    for (const n of [0, 3, 150, 9999]) {
      const html = render(n);
      const heading = html.match(/<div class="([^"]*justify-between[^"]*)"><h4/)?.[1] ?? "";
      expect(heading).toContain("items-baseline");
      expect(html.match(/<p class="([^"]*)"/)?.[1]).toContain("whitespace-nowrap");
    }
  });
});

describe("Add to cart outcome", () => {
  const tryAdding = async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => root.render(<Add productId="inverter" variantId="48v" stockNumber={3} price={48000} />));
    const button = Array.from(container.querySelectorAll("button")).find(element => element.textContent === "Add to Cart")!;
    await act(async () => button.click());
    const alert = container.querySelector('[role="alert"]')?.textContent;
    await act(async () => root.unmount());
    container.remove();
    return alert;
  };

  it("goes to order review only after the item was added", async () => {
    await tryAdding();
    expect(state.addItem).toHaveBeenCalledWith({}, "inverter", 1, { variantId: "48v" });
    expect(state.push).toHaveBeenCalledWith("/cart");
  });

  it("stays on the product page and explains a failed add", async () => {
    state.error = "We couldn't add this item. Please try again.";
    state.addItem.mockResolvedValue(false);
    expect(await tryAdding()).toContain("couldn't add this item");
    expect(state.push).not.toHaveBeenCalled();
  });
});
