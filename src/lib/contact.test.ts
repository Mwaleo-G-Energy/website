import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Mwaleo contact configuration", () => {
  it("keeps the owner-confirmed opening hours for pages and structured data", async () => {
    const { SHOP_OPENING_HOURS, SUNDAY_HOURS_NOTE } = await import("./contact");
    expect(SHOP_OPENING_HOURS.map(({ display }) => display)).toEqual([
      "Monday–Friday: 8:00 AM–6:30 PM",
      "Saturday: 10:00 AM–6:00 PM",
    ]);
    expect(SHOP_OPENING_HOURS.map(({ opens, closes }) => [opens, closes])).toEqual([
      ["08:00", "18:30"],
      ["10:00", "18:00"],
    ]);
    expect(SHOP_OPENING_HOURS.map(({ dayOfWeek }) => dayOfWeek)).toEqual([
      ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      ["Saturday"],
    ]);
    expect(SUNDAY_HOURS_NOTE).toBe("Sunday: Hours are not confirmed. Contact us before visiting.");
  });

  it("uses the confirmed shop number for WhatsApp and calls by default", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_WHATSAPP_NUMBER", undefined);
    vi.stubEnv("NEXT_PUBLIC_MWALEO_PHONE_NUMBER", undefined);
    const contact = await import("./contact");
    expect(contact.WHATSAPP_URL).toBe("https://wa.me/254717338060");
    expect(contact.PHONE_URL).toBe("tel:+254717338060");
  });

  it("builds the link from an international number", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_WHATSAPP_NUMBER", " 254700000000 ");
    expect((await import("./contact")).WHATSAPP_URL).toBe("https://wa.me/254700000000");
  });

  it("uses the confirmed WhatsApp number when its override is malformed", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_WHATSAPP_NUMBER", "+254717338060");
    expect((await import("./contact")).WHATSAPP_URL).toBe("https://wa.me/254717338060");
  });

  it("uses the confirmed phone number when its override is malformed", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_PHONE_NUMBER", "0700 000 000");
    expect((await import("./contact")).PHONE_URL).toBe("tel:+254717338060");
  });

  it("allows WhatsApp and call numbers to be overridden independently", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_WHATSAPP_NUMBER", "254711111111");
    vi.stubEnv("NEXT_PUBLIC_MWALEO_PHONE_NUMBER", "254722222222");
    const contact = await import("./contact");
    expect(contact.WHATSAPP_URL).toBe("https://wa.me/254711111111");
    expect(contact.PHONE_URL).toBe("tel:+254722222222");
  });
});
