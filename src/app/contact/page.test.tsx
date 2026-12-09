import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ContactPage from "@/app/contact/page";
vi.mock("@/lib/contact", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contact")>()),
  WHATSAPP_URL: "https://wa.me/254717338060",
  PHONE_URL: "tel:+254717338060",
}));

const html = renderToStaticMarkup(<ContactPage />);

describe("Contact page", () => {
  it("shows the confirmed locality and links to the confirmed shop contacts", () => {
    expect(html).toContain("Contact Mwaleo Green Energy");
    expect(html).toContain("Gaberone Plaza, 3rd Floor, Rm T17, Nairobi CBD");
    expect(html).toContain('href="https://wa.me/254717338060"');
    expect(html).toContain('href="tel:+254717338060"');
    expect(html).not.toMatch(/Stanbank House/i);
  });

  it("lists the Kilifi office with its own heading, and says its hours are not confirmed", () => {
    expect(html).toContain(">Nairobi CBD</h3>");
    expect(html).toContain(">Kilifi Town</h3>");
    expect(html).toContain("Olaitiptip Market, Kilifi Town");
    expect(html).toContain("Opening hours are not confirmed yet. Call before visiting.");
    expect(html.indexOf("Monday–Friday")).toBeLessThan(html.indexOf("Kilifi Town"));
  });

  it("offers a call button for each number, showing the number", () => {
    expect(html).toContain('href="tel:+254755365561"');
    expect(html).toContain(">Call 0717 338 060</a>");
    expect(html).toContain(">Call 0755 365 561</a>");
  });

  it("shows the confirmed weekday and Saturday hours, and that the shop is closed on Sunday", () => {
    expect(html).toContain("Opening hours");
    expect(html).toContain("Monday–Friday: 8:00 AM–6:30 PM");
    expect(html).toContain("Saturday: 10:00 AM–6:00 PM");
    expect(html).toContain("Sunday: Closed");
    expect(html).not.toContain("Hours are not confirmed. Contact us");
  });

  it("checks whether the Wix form is available before claiming it can send messages", () => {
    expect(html).toContain("Send us a message");
    expect(html).toContain("Loading the message form");
    expect(html).not.toMatch(/sent successfully|message has been sent/i);
  });

  it("makes no delivery or returns promises and has one main heading", () => {
    expect(html).not.toMatch(/free (delivery|shipping)|30-day|3-7 business/i);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*font-display/);
  });
});
