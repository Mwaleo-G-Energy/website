// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ query: "", pathname: "/shop", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.query),
  useRouter: () => ({ replace: nav.replace }),
}));

import Filter, { cleanPrice, nextUrl, orderedPrices } from "@/components/Filter";

const render = (query = "", bounds?: { min: number; max: number }) => {
  nav.query = query;
  return renderToStaticMarkup(<Filter bounds={bounds} />);
};

describe("Filter", () => {
  it("sorts inside the homepage without scrolling or dropping the selected category", async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    nav.pathname = "/";
    nav.query = "cat=off-grid-inverters-1&min=30000";
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(async () => root.render(<Filter />));
      const sort = container.querySelector<HTMLSelectElement>('select[name="sort"]')!;
      await act(async () => {
        sort.value = "asc price";
        sort.dispatchEvent(new Event("change", { bubbles: true }));
      });
      expect(nav.replace).toHaveBeenLastCalledWith("/?cat=off-grid-inverters-1&min=30000&sort=asc+price", { scroll: false });
    } finally {
      await act(async () => root.unmount());
      nav.pathname = "/shop";
      nav.query = "";
    }
  });

  it("applies typed homepage prices without scrolling away from the catalogue", async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    nav.pathname = "/";
    nav.query = "cat=off-grid-inverters-1&sort=asc+price";
    const container = document.createElement("div");
    // Use a connected form so browser form data follows the same path as the real price controls.
    document.body.append(container);
    const formRoot = createRoot(container);
    try {
      await act(async () => formRoot.render(<Filter />));
      await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click());
      container.querySelector<HTMLInputElement>('[name="min"]')!.value = "30,000";
      container.querySelector<HTMLInputElement>('[name="max"]')!.value = "80,000";
      await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
      expect(nav.replace).toHaveBeenLastCalledWith("/?cat=off-grid-inverters-1&sort=asc+price&min=30000&max=80000", { scroll: false });
    } finally {
      await act(async () => formRoot.unmount());
      container.remove();
      nav.pathname = "/shop";
      nav.query = "";
    }
  });
  it("keeps mobile controls collapsed behind one accessible, compact disclosure", () => {
    const html = render();
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>.*Filter &amp; sort/s);
    expect(html).toContain('class="hidden flex-col');
    expect(html).toContain("md:flex");
  });

  it("shows how many filter groups are active without opening the panel", () => {
    expect(render("sort=asc+price&min=1000")).toContain("Filter &amp; sort · 2 active");
  });

  it("puts other controls first, beside a round filter button that only phones show", () => {
    nav.query = "sort=asc+price&min=1000";
    const html = renderToStaticMarkup(<Filter leading={<nav>Category pills</nav>} />);
    const row = html.match(/<div class="flex items-center gap-2">.*?<\/button><\/div>/s)?.[0] ?? "";
    expect(row).toContain("Category pills");
    expect(row).toMatch(/<button[^>]*aria-label="Filter and sort, 2 active"[^>]*aria-expanded="false"[^>]*aria-controls="shop-filter-panel"/);
    expect(row).toMatch(/<button[^>]*class="[^"]*h-11 w-11[^"]*md:hidden"/);
    expect(row).toContain("<svg");
    expect(html).not.toContain("Filter &amp; sort");
    expect(html).toContain('class="hidden flex-col');
  });

  it("lines up Price and Sort on larger screens and keeps the panel clear in the dark theme", () => {
    const html = render();
    const panel = html.match(/<div id="shop-filter-panel"[^>]*>/)?.[0] ?? "";
    expect(panel).toContain("md:items-center");
    expect(panel).toContain("bg-[var(--surface)]");
    expect(panel).not.toMatch(/ bg-white /);
    expect(html).toMatch(/<div class="md:flex md:items-center md:gap-3"><label[^>]*md:mb-0[^>]*>Sort by<\/label>/);
    expect(html).toMatch(/<select[^>]*class="[^"]*min-h-11/);
  });

  it("names the round filter button without a count when nothing is chosen", () => {
    nav.query = "";
    const html = renderToStaticMarkup(<Filter leading={<nav>Category pills</nav>} />);
    expect(html).toContain('aria-label="Filter and sort"');
    expect(html).not.toContain("bg-brand-gold px-1");
  });

  it("offers sorting and a price range, each with a visible label", () => {
    const html = render();
    expect(html).toMatch(/<label[^>]*>Sort by<\/label>/);
    expect(html).toMatch(/<label[^>]*>Min price<\/label>/);
    expect(html).toMatch(/<label[^>]*>Max price<\/label>/);
    expect(html).toContain('name="sort"');
    expect(html).toContain('name="min"');
    expect(html).toContain('name="max"');
  });

  it("lists the sort choices with the right direction", () => {
    const html = render();
    expect(html).toContain('value="asc price">Price: low to high');
    expect(html).toContain('value="desc price">Price: high to low');
    expect(html).toContain('value="desc created">Newest first');
    expect(html).not.toContain("Oldest");
  });

  it("drops the controls that did nothing", () => {
    const html = render();
    for (const gone of ["Physical", "Digital", "New Arrival", "Popular", "All Filters", 'name="type"', 'name="cat"']) {
      expect(html).not.toContain(gone);
    }
  });

  it("keeps what the shopper already chose", () => {
    const html = render("sort=asc+price&min=1000&max=5000");
    expect(html).toMatch(/<option value="asc price" selected/);
    expect(html).toContain('value="1000"');
    expect(html).toContain('value="5000"');
  });

  it("applies the price range with a button and can clear it", () => {
    const html = render("min=1000");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Apply<\/button>/);
    expect(html).toContain("Clear");
  });

  it("uses numeric keyboards for prices and no pink", () => {
    const html = render();
    expect(html).toContain('inputMode="numeric"');
    expect(html).not.toMatch(/pink|F35C7A|EBEDED/i);
  });
});

describe("nextUrl", () => {
  it("sets a choice and always goes back to the first page, so a filter cannot strand the shopper past the end", () => {
    expect(nextUrl("/shop", new URLSearchParams("cat=panels&page=2"), { sort: "asc price" })).toBe(
      "/shop?cat=panels&sort=asc+price"
    );
  });

  it("removes a choice that is emptied", () => {
    expect(nextUrl("/shop", new URLSearchParams("min=100&max=900"), { min: "", max: "900" })).toBe("/shop?max=900");
  });

  it("goes to the bare page when nothing is left", () => {
    expect(nextUrl("/list", new URLSearchParams("min=100"), { min: "" })).toBe("/list");
  });
});

describe("cleanPrice", () => {
  it("keeps whole numbers and strips commas, spaces and a currency mark", () => {
    expect(cleanPrice("3000")).toBe("3000");
    expect(cleanPrice(" 3,500 ")).toBe("3500");
    expect(cleanPrice("KES 1,200")).toBe("1200");
  });

  it("drops anything that is not a price", () => {
    for (const junk of ["abc", "", "-5", "0x10", "1.5.2", "  "]) expect(cleanPrice(junk)).toBe("");
  });
});

describe("orderedPrices", () => {
  it("swaps a minimum that is above the maximum", () => {
    expect(orderedPrices("5000", "1000")).toEqual({ min: "1000", max: "5000" });
    expect(orderedPrices("1000", "5000")).toEqual({ min: "1000", max: "5000" });
    expect(orderedPrices("", "5000")).toEqual({ min: "", max: "5000" });
  });
});

describe("Filter boxes", () => {
  it("are rebuilt when the address changes, so they never show a price the list is no longer filtered by", () => {
    const withPrice = render("min=3000");
    const without = render("");
    expect(withPrice).toContain('value="3000"');
    expect(without).not.toContain('value="3000"');
  });
});

describe("compact price filter", () => {
  const bounds = { min: 0, max: 6500 };

  it("starts as a quiet Price button with the numeric fields hidden", () => {
    const html = render("", bounds);
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toMatch(/<form[^>]*role="dialog"[^>]*hidden=""/);
    expect(html).not.toContain('type="range"');
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toContain("KES 6,500");
  });

  it("shows only the chosen range beside the price label", () => {
    const html = render("min=3000&max=4500", bounds);
    expect(html).toContain("KES 3,000 – 4,500");
    expect(html).toContain('value="3000"');
    expect(html).toContain('value="4500"');
    expect(html).toContain("Clear");
    expect(render("min=3000", bounds)).toContain("From KES 3,000");
    expect(render("max=4500", bounds)).toContain("Up to KES 4,500");
  });

  it("works without price bounds and offers Clear only for an active price filter", () => {
    expect(render("", undefined)).toContain('name="min"');
    expect(render("", bounds)).not.toContain(">Clear<");
    expect(render("min=1000", bounds)).toContain(">Clear<");
  });

  it("focuses the minimum field when opened, closes on Escape and outside clicks, and returns keyboard focus", async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    nav.query = "";
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(<Filter bounds={bounds} />));
      const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
      const form = container.querySelector("form")!;
      await act(async () => trigger.click());
      expect(form.hidden).toBe(false);
      expect(document.activeElement).toBe(container.querySelector('[name="min"]'));
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      expect(form.hidden).toBe(true);
      expect(document.activeElement).toBe(trigger);
      await act(async () => trigger.click());
      await act(async () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
      expect(form.hidden).toBe(true);
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });
});

describe("slider handle colours", () => {
  it("use neutral brand colours in both themes", () => {
    const css = require("node:fs").readFileSync("src/app/globals.css", "utf8") as string;
    expect(css).toMatch(/--range-thumb,\s*var\(--ink\)/);
    expect(css).toMatch(/\.dark \.price-range\s*{[^}]*--range-thumb:\s*var\(--on-ink\)/);
    const start = css.indexOf("Price slider");
    const slider = css.slice(start, css.indexOf("--range-ring", css.indexOf(".dark .price-range")) + 40);
    expect(slider).not.toMatch(/f9c92b|var\(--gold/i);
  });
});
