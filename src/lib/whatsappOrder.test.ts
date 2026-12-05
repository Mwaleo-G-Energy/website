import { describe, expect, it, vi } from "vitest";
import { orderMessage, orderUrl, searchEnquiryMessage, searchEnquiryUrl } from "@/lib/whatsappOrder";
import { WHATSAPP_NUMBER } from "@/lib/contact";

vi.mock("@/lib/contact", () => ({
  WHATSAPP_NUMBER: "254700000000",
  WHATSAPP_URL: "https://wa.me/254700000000",
  PHONE_URL: "tel:+254717338060",
}));

const product = { name: "Felicity IVEM6048-II 6 kW Off-Grid Inverter", price: 3500, url: "https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii" };

describe("orderMessage", () => {
  it("names the product, the price and the page, so the shop knows exactly what is wanted", () => {
    const text = orderMessage(product);
    expect(text).toContain("Felicity IVEM6048-II 6 kW Off-Grid Inverter");
    expect(text).toContain("KES 3,500");
    expect(text).toContain("https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii");
    expect(text).toMatch(/quote/i);
  });

  it("leaves the price out when there is none rather than writing a wrong one", () => {
    const text = orderMessage({ ...product, price: undefined });
    expect(text).not.toMatch(/KES|NaN|undefined/);
  });

  it("keeps each part on its own line", () => {
    expect(orderMessage(product).split("\n").length).toBeGreaterThanOrEqual(4);
  });
});

describe("orderMessage options and odd values", () => {
  it("asks the shop to confirm the choice when the product has options, since the link cannot know the shopper's choice", () => {
    expect(orderMessage({ ...product, hasOptions: true })).toMatch(/which option|options/i);
    expect(orderMessage(product)).not.toMatch(/option/i);
  });

  it("leaves out a price of zero or below, which is never a real price", () => {
    expect(orderMessage({ ...product, price: 0 })).not.toMatch(/KES/);
    expect(orderMessage({ ...product, price: -5 })).not.toMatch(/KES/);
  });
});

describe("orderUrl", () => {
  it("still makes a link when a name holds a broken character such as half an emoji", () => {
    const broken = `Solar set \uD83D`;
    expect(() => orderUrl({ ...product, name: broken })).not.toThrow();
    expect(new URL(orderUrl({ ...product, name: broken })!).searchParams.get("text")).toContain("Solar set");
  });

  it("opens a chat with the shop's number and the message ready to send", () => {
    const url = orderUrl(product)!;
    expect(url.startsWith(`https://wa.me/${WHATSAPP_NUMBER}?text=`)).toBe(true);
    const text = new URL(url).searchParams.get("text");
    expect(text).toBe(orderMessage(product));
  });

  it("encodes characters that would break the link, such as & # and quotes", () => {
    const url = orderUrl({ ...product, name: `Solar & "Set" #1` })!;
    expect(url).not.toMatch(/\s/);
    expect(url).not.toContain('"');
    expect(url.split("?")[1]).not.toContain("#");
    expect(new URL(url).searchParams.get("text")).toContain(`Solar & "Set" #1`);
  });
});

describe("searchEnquiryUrl", () => {
  it("opens a chat that says what the shopper searched for, trimmed", () => {
    expect(searchEnquiryMessage("  5kw inverter ")).toBe('Hello Mwaleo Green Energy, I searched your website for "5kw inverter". Do you have something that fits?');
    const url = searchEnquiryUrl("5kw & #2")!;
    expect(url.startsWith(`https://wa.me/${WHATSAPP_NUMBER}?text=`)).toBe(true);
    expect(url.split("?")[1]).not.toContain("#");
    expect(new URL(url).searchParams.get("text")).toContain('"5kw & #2"');
  });
});
