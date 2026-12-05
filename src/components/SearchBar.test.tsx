// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import SearchBar, { SearchButton } from "@/components/SearchBar";
import { useSearchStore } from "@/hooks/useSearchStore";

afterEach(() => useSearchStore.setState({ open: false }));

const click = async (ui: React.ReactElement) => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(ui));
  const link = container.querySelector("a")!;
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  await act(async () => {
    link.dispatchEvent(event);
  });
  await act(async () => root.unmount());
  container.remove();
  return event;
};

describe("SearchBar", () => {
  it("looks like a search field and says what can be searched", () => {
    const html = renderToStaticMarkup(<SearchBar />);
    expect(html).toContain("Search by model, kW or kWh");
    expect(html).toContain('href="/search"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("min-h-11");
  });

  it("opens the search box instead of leaving the page", async () => {
    const event = await click(<SearchBar />);
    expect(event.defaultPrevented).toBe(true);
    expect(useSearchStore.getState().open).toBe(true);
  });
});

describe("SearchButton", () => {
  it("is a round, labelled button at least 44 px wide", () => {
    const html = renderToStaticMarkup(<SearchButton />);
    expect(html).toContain('aria-label="Search products"');
    expect(html).toContain("h-11 w-11");
    expect(html).toContain('href="/search"');
  });

  it("opens the search box", async () => {
    await click(<SearchButton />);
    expect(useSearchStore.getState().open).toBe(true);
  });
});
