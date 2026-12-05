// @vitest-environment jsdom
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { quantitiesIn, type SearchProduct } from "@/lib/productSearch";

const nav = vi.hoisted(() => ({ pathname: "/shop", push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: nav.push }) }));
const index = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/searchIndexClient", () => ({ loadSearchIndex: index.load }));

import SiteSearch, { BOX_RESULTS, resultsHref } from "@/components/SiteSearch";
import { useSearchStore } from "@/hooks/useSearchStore";

const product = (id: string, name: string): SearchProduct => ({
  id, slug: id, name, imageUrl: null, hoverImageUrl: null, priceLabel: "KES 1", compareAtLabel: null, discountPercent: null,
  stockStatus: "in_stock", categories: ["Off-grid inverters"], phases: [],
  facets: quantitiesIn(name).map(({ kind, min, max }) => ({ kind, min, max })), specs: [],
});
const shop = [2, 3, 4, 6, 8, 10, 12].map((kw) => product(`inv-${kw}`, `${kw} kW Off-Grid Inverter (IVEM${kw}048)`));

let container: HTMLDivElement;
let root: Root;

const mount = async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<SiteSearch />));
};
const box = () => container.querySelector<HTMLElement>("[data-site-search]")!;
const field = () => container.querySelector<HTMLInputElement>('input[name="q"]')!;
const open = async () => act(async () => useSearchStore.getState().openSearch());
const type = async (text: string) =>
  act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const key = async (target: EventTarget, k: string, extra: KeyboardEventInit = {}) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...extra }));
  });
const state = () => container.querySelector("[data-search-state]")?.getAttribute("data-search-state");

beforeEach(async () => {
  index.load.mockReset();
  index.load.mockResolvedValue(shop);
  nav.pathname = "/shop";
  nav.push.mockClear();
  await mount();
});

afterEach(async () => {
  await act(async () => useSearchStore.getState().closeSearch({ restoreFocus: false }));
  await act(async () => root.unmount());
  container.remove();
});

describe("SiteSearch", () => {
  it("is hidden and out of the way until opened, with its field out of the tab order", () => {
    expect(box().getAttribute("aria-hidden")).toBe("true");
    expect(box().className).toContain("pointer-events-none");
    expect(field().tabIndex).toBe(-1);
    expect(index.load).not.toHaveBeenCalled();
  });

  it("opens as a labelled dialog with the field focused, and fetches the products on first opening", async () => {
    await open();
    expect(box().hasAttribute("aria-hidden")).toBe(false);
    expect(container.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe("Search products");
    expect(document.activeElement).toBe(field());
    expect(index.load).toHaveBeenCalledTimes(1);
    expect(state()).toBe("start");
    expect(container.querySelector('[aria-label="Suggested searches"]')?.textContent).toContain("6 kW");
  });

  it(`shows the best ${BOX_RESULTS} results and a link to all of them`, async () => {
    await open();
    await type("inverter");
    expect(state()).toBe("results");
    expect(container.querySelectorAll("[data-search-result]")).toHaveLength(BOX_RESULTS);
    const all = container.querySelector<HTMLAnchorElement>("[data-search-all]")!;
    expect(all.textContent).toBe(`View all ${shop.length} results`);
    expect(all.getAttribute("href")).toBe("/search?q=inverter");
  });

  it("labels the closest sizes and offers WhatsApp when the size asked for is not sold", async () => {
    await open();
    await type("5kw");
    expect(container.querySelector("[data-search-notes]")?.textContent).toBe("No 5 kW match. Showing the closest sizes: 4 kW and 6 kW.");
    expect(container.querySelector("[data-search-whatsapp]")).not.toBeNull();
    expect(container.querySelector("[data-search-all]")).toBeNull();
  });

  it("puts a Closest sizes label between exact and near results", async () => {
    await open();
    await type("6kw");
    const text = container.querySelector("ul[aria-label]")!.textContent ?? "";
    expect(text.indexOf("6 kW Off-Grid")).toBeLessThan(text.indexOf("Closest sizes"));
  });

  it("offers WhatsApp when nothing matches", async () => {
    await open();
    await type("fridge");
    expect(state()).toBe("empty");
    expect(container.querySelector("[data-search-whatsapp]")?.textContent).toContain("fridge");
  });

  it("moves through the results with the arrow keys and back to the field", async () => {
    await open();
    await type("inverter");
    const links = container.querySelectorAll<HTMLAnchorElement>("[data-search-result]");
    await key(field(), "ArrowDown");
    expect(document.activeElement).toBe(links[0]);
    await key(links[0], "ArrowDown");
    expect(document.activeElement).toBe(links[1]);
    await key(links[1], "ArrowUp");
    await key(links[0], "ArrowUp");
    expect(document.activeElement).toBe(field());
  });

  it("goes to the results page on Enter", async () => {
    await open();
    await type("  6kw ");
    await act(async () => {
      field().form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(nav.push).toHaveBeenCalledWith(resultsHref("6kw"));
    expect(useSearchStore.getState().open).toBe(false);
  });

  it("closes on Escape and on Cancel", async () => {
    await open();
    await key(field(), "Escape");
    expect(useSearchStore.getState().open).toBe(false);
    await open();
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Cancel")!.click();
    });
    expect(useSearchStore.getState().open).toBe(false);
  });

  it("opens with / or Ctrl+K, but not while the shopper is typing elsewhere", async () => {
    await key(window, "/");
    expect(useSearchStore.getState().open).toBe(true);
    await act(async () => useSearchStore.getState().closeSearch());
    await key(window, "k", { ctrlKey: true });
    expect(useSearchStore.getState().open).toBe(true);
    await act(async () => useSearchStore.getState().closeSearch());
    const other = document.createElement("input");
    document.body.append(other);
    await key(other, "/");
    expect(useSearchStore.getState().open).toBe(false);
    other.remove();
  });

  it("stops the page behind from scrolling while open", async () => {
    await open();
    expect(document.body.style.overflow).toBe("hidden");
    await act(async () => useSearchStore.getState().closeSearch());
    expect(document.body.style.overflow).toBe("");
  });

  it("says so and offers to try again when the products cannot be loaded", async () => {
    index.load.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(state()).toBe("error");
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Try again")!.click();
    });
    expect(index.load).toHaveBeenCalledTimes(2);
    expect(state()).toBe("start");
  });

  it("closes when the shopper moves to another page", async () => {
    await open();
    nav.pathname = "/ivem6048-ii";
    await act(async () => root.render(<SiteSearch />));
    expect(useSearchStore.getState().open).toBe(false);
  });
});

describe("resultsHref", () => {
  it("trims and encodes the search", () => {
    expect(resultsHref(" 5 kw & more ")).toBe("/search?q=5%20kw%20%26%20more");
  });
});
