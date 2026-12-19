import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hideWhileScrolling = vi.hoisted(() => vi.fn(() => () => {}));
const usePathname = vi.hoisted(() => vi.fn(() => "/"));
vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://wa.me/254700000000", PHONE_URL: "tel:+254717338060" }));
vi.mock("@/lib/scrollHider", () => ({ hideWhileScrolling }));
vi.mock("next/navigation", () => ({ usePathname }));
// Run effects at once, since the server renderer never runs them.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (effect: () => void) => effect(),
}));

import WhatsAppButton from "@/components/WhatsAppButton";

beforeEach(() => {
  hideWhileScrolling.mockClear();
  usePathname.mockReturnValue("/");
  vi.stubGlobal("window", new EventTarget());
});

describe("WhatsAppButton", () => {
  it("listens for the page scrolling and starts visible", () => {
    const html = renderToStaticMarkup(<WhatsAppButton />);
    expect(hideWhileScrolling).toHaveBeenCalledTimes(1);
    expect(hideWhileScrolling).toHaveBeenCalledWith(globalThis.window, expect.any(Function));
    expect(html).toContain("opacity-100");
  });

  it("is on every page, including the contact and shop pages", () => {
    for (const path of ["/shop", "/contact", "/solar-panels"]) {
      usePathname.mockReturnValue(path);
      hideWhileScrolling.mockClear();
      expect(renderToStaticMarkup(<WhatsAppButton />)).toContain("whatsapp-float");
      expect(hideWhileScrolling).toHaveBeenCalledTimes(1);
    }
  });

  it("leaves the cart's order-specific WhatsApp action unobstructed", () => {
    usePathname.mockReturnValue("/cart");
    expect(renderToStaticMarkup(<WhatsAppButton />)).toBe("");
    expect(hideWhileScrolling).not.toHaveBeenCalled();
  });
});
