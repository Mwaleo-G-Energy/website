// @vitest-environment jsdom
import { Children, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));
vi.mock("@/components/ShopListing", () => ({ default: () => null }));
vi.mock("@/components/CategoryCarousel", () => ({ default: () => null }));
vi.mock("@/lib/categoryData", () => ({ getCategoryPages: vi.fn() }));
vi.mock("@/lib/contact", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contact")>()),
  WHATSAPP_URL: "https://wa.me/254717338060",
}));

import HomePage from "./page";

const closingSection = () => {
  const page = HomePage({});
  const sections = Children.toArray(page.props.children).filter(isValidElement);
  const section = sections.at(-1) as ReactElement;
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(section);
  return container;
};

describe("homepage closing enquiry", () => {
  it("ends the homepage with a named section and the approved tagline", () => {
    const container = closingSection();
    const section = container.querySelector("section");
    const heading = container.querySelector("h2");
    expect(section?.getAttribute("aria-labelledby")).toBe(heading?.id);
    expect(heading?.textContent).toBe("GREEN ENERGY");
    expect(container.querySelector("p")?.textContent).toBe("Solar equipment for your home or business.");
    expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
    expect(container.querySelector("img")?.getAttribute("loading")).toBe("lazy");
  });

  it("offers a direct quote through the shop's WhatsApp contact", () => {
    const link = closingSection().querySelector("a");
    expect(link?.href).toBe("https://wa.me/254717338060");
    expect(link?.textContent).toContain("Get a quote on WhatsApp");
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toContain("noopener");
    expect(link?.textContent).toContain("opens in a new tab");
  });
});
