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

  it("shows the confirmed weekday and Saturday hours and asks visitors to confirm Sunday", () => {
    expect(html).toContain("Opening hours");
    expect(html).toContain("Monday–Friday: 8:00 AM–6:30 PM");
    expect(html).toContain("Saturday: 10:00 AM–6:00 PM");
    expect(html).toContain("Sunday: Hours are not confirmed. Contact us before visiting.");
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
