import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import OrderOnWhatsApp from "@/components/OrderOnWhatsApp";

vi.mock("@/lib/contact", () => ({
  WHATSAPP_NUMBER: "254700000000",
  WHATSAPP_URL: "https://wa.me/254700000000",
}));

const html = renderToStaticMarkup(
  <OrderOnWhatsApp name="Felicity IVEM6048-II" price={3500} url="https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii" />
);

describe("OrderOnWhatsApp", () => {
  it("is a link that opens WhatsApp in a new tab, safely", () => {
    expect(html).toContain('href="https://wa.me/254700000000?text=');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("says what it does, and that it opens a new tab, for a screen reader, starting with the words on the button", () => {
    expect(html).toContain("Get a WhatsApp quote");
    expect(html).toMatch(/aria-label="Get a WhatsApp quote: Felicity IVEM6048-II \(opens in a new tab\)"/);
  });

  it("passes on that the product has options", () => {
    const withOptions = renderToStaticMarkup(<OrderOnWhatsApp name="Notebook" url="https://x/n" hasOptions />);
    expect(decodeURIComponent(withOptions)).toMatch(/option/i);
  });

  it("is tall enough to tap on a phone", () => {
    expect(html).toMatch(/min-h-1[12]|min-h-\[4[4-8]px\]|h-1[12]/);
  });

  it("keeps product calls on WhatsApp instead of adding a second action", () => {
    expect(html).not.toContain("Call Mwaleo");
    expect(html).not.toContain("tel:");
  });

  it("uses colours that work in the light and dark themes, and no pink", () => {
    expect(html).not.toMatch(/pink|rose|fuchsia/);
    expect(html).toContain("text-gray-900");
  });

  it("marks itself so the floating chat icon can stay clear of it", () => {
    expect(html).toContain("data-wa-cta");
  });

  describe("on a product card", () => {
    const card = renderToStaticMarkup(<OrderOnWhatsApp compact name="Felicity IVEM6048-II" url="https://x/p" />);

    it("keeps the label short enough for one line on a narrow phone", () => {
      expect(card).toMatch(/>\s*WhatsApp quote\s*</);
      expect(card).not.toContain("Get a WhatsApp quote<");
      expect(card).toContain("whitespace-nowrap");
      expect(card).toContain("text-sm");
    });

    it("names itself for a screen reader starting with the words on the button", () => {
      expect(card).toMatch(/aria-label="WhatsApp quote: Felicity IVEM6048-II \(opens in a new tab\)"/);
    });

    it("is still tall enough to tap, and still marked", () => {
      expect(card).toMatch(/min-h-12/);
      expect(card).toContain("data-wa-cta");
    });
  });
});
