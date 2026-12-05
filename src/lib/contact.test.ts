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

  it("writes Kenyan numbers the way people dial them, and others in full", async () => {
    const { localPhone } = await import("./contact");
    expect(localPhone("254717338060")).toBe("0717 338 060");
    expect(localPhone("254755365561")).toBe("0755 365 561");
    expect(localPhone("447700900123")).toBe("+447700900123");
  });

  it("offers a call link for each confirmed number, main number first", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_PHONE_NUMBER", undefined);
    const { CALL_LINKS } = await import("./contact");
    expect(CALL_LINKS).toEqual([
      { href: "tel:+254717338060", label: "Call 0717 338 060" },
      { href: "tel:+254755365561", label: "Call 0755 365 561" },
    ]);
  });

  it("does not repeat the second number when the main number is set to the same one", async () => {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_PHONE_NUMBER", "254755365561");
    expect((await import("./contact")).CALL_LINKS).toEqual([{ href: "tel:+254755365561", label: "Call 0755 365 561" }]);
  });

  it("names the Kilifi office without claiming opening hours for it", async () => {
    const { KILIFI_ADDRESS, KILIFI_HOURS_NOTE } = await import("./contact");
    expect(KILIFI_ADDRESS).toBe("Olaitiptip Market, Kilifi Town");
    expect(KILIFI_HOURS_NOTE).not.toMatch(/\d/);
  });
});
