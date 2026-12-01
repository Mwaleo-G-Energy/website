import { afterEach, describe, expect, it, vi } from "vitest";
import { campaignParamsFromSearch, enquiryEventForHref, initializeAnalytics, sanitizePageUrl, sanitizeReferrerUrl, shouldTrackContactSubmission, trackAnalyticsEvent, trackPageView } from "@/lib/analytics";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("campaignParamsFromSearch", () => {
  it("keeps only campaign source, medium and name", () => {
    expect(campaignParamsFromSearch("?utm_source=google&utm_medium=cpc&utm_campaign=solar-winter&email=jane%40example.com"))
      .toEqual({ campaign_source: "google", campaign_medium: "cpc", campaign_name: "solar-winter" });
  });

  it("drops contact-like values and leaves absent campaign fields out", () => {
    expect(campaignParamsFromSearch("?utm_source=jane%40example.com&utm_medium=%2B254717338060&utm_campaign=solar"))
      .toEqual({ campaign_name: "solar" });
    expect(campaignParamsFromSearch("?utm_source=" )).toEqual({});
  });

  it("keeps date-based campaign names while dropping phone-number values", () => {
    expect(campaignParamsFromSearch("?utm_campaign=winter-2026-12-01&utm_source=254717338060"))
      .toEqual({ campaign_name: "winter-2026-12-01" });
  });
});

describe("enquiryEventForHref", () => {
  it("maps WhatsApp and phone links to separate events", () => {
    expect(enquiryEventForHref("https://wa.me/254717338060?text=product%20details")).toBe("whatsapp_click");
    expect(enquiryEventForHref("https://api.whatsapp.com/send?phone=254717338060")).toBe("whatsapp_click");
    expect(enquiryEventForHref("whatsapp://send?phone=254717338060")).toBe("whatsapp_click");
    expect(enquiryEventForHref("http://wa.me/254717338060")).toBe("whatsapp_click");
    expect(enquiryEventForHref("tel:+254717338060")).toBe("phone_click");
    expect(enquiryEventForHref("mailto:shop@example.com")).toBeNull();
  });
});

describe("sanitizePageUrl", () => {
  it("keeps the page path and safe UTM fields while dropping other query data and fragments", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar&email=jane%40example.com&token=secret#top"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar");
  });

  it("removes order IDs from page paths before sending them to analytics", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/orders/private-order-id?secret=123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/orders/:id");
  });

  it("rejects non-web URLs", () => {
    expect(sanitizePageUrl("tel:+254717338060")).toBeUndefined();
  });
});

describe("sanitizeReferrerUrl", () => {
  it("keeps internal page paths but reduces external referrers to their origin", () => {
    expect(sanitizeReferrerUrl("https://www.google.com/search?q=personal+search"))
      .toBe("https://www.google.com");
    expect(sanitizeReferrerUrl("https://www.mwaleogreenenergy.co.ke/orders/order-123?email=private@example.com"))
      .toBe("https://www.mwaleogreenenergy.co.ke/orders/:id");
  });
});

describe("trackAnalyticsEvent", () => {
  it("does not send events without a valid GA4 measurement ID", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag });
    trackAnalyticsEvent("whatsapp_click", "");
    expect(gtag).not.toHaveBeenCalled();
  });

  it("sends the event with a sanitized page URL and no clicked link or enquiry details", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      gtag,
      location: { href: "https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar&email=jane%40example.com" },
      document: { referrer: "https://www.google.com/search?q=jane%40example.com" },
    });
    trackAnalyticsEvent("whatsapp_click", "G-ABC123");
    expect(gtag).toHaveBeenNthCalledWith(1, "set", {
      page_location: "https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar",
      page_referrer: "https://www.google.com",
    });
    expect(gtag).toHaveBeenNthCalledWith(2, "event", "whatsapp_click", {
      page_location: "https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar",
      page_referrer: "https://www.google.com",
    });
  });
});

describe("initializeAnalytics", () => {
  it("queues tag setup before page views and sets only sanitized automatic event locations", () => {
    const dataLayer: unknown[] = [];
    vi.stubGlobal("window", {
      dataLayer,
      location: { href: "https://www.mwaleogreenenergy.co.ke/orders/private-id?email=jane%40example.com" },
      document: { referrer: "https://www.google.com/search?q=jane%40example.com" },
    });

    initializeAnalytics("G-ABC123");
    initializeAnalytics("G-ABC123");

    expect(dataLayer).toHaveLength(2);
    expect(Array.from(dataLayer[0] as IArguments).slice(0, 1)).toEqual(["js"]);
    expect(Array.from(dataLayer[1] as IArguments)).toEqual([
      "config",
      "G-ABC123",
      {
        send_page_view: false,
        page_location: "https://www.mwaleogreenenergy.co.ke/orders/:id",
        page_referrer: "https://www.google.com",
      },
    ]);
  });
});

describe("trackPageView", () => {
  it("sends a manual page view with only sanitized locations", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag });
    trackPageView(
      "https://www.mwaleogreenenergy.co.ke/orders/order-123?email=jane%40example.com",
      "https://www.google.com/search?q=jane%40example.com",
      "G-ABC123"
    );
    expect(gtag).toHaveBeenCalledWith("event", "page_view", {
      page_location: "https://www.mwaleogreenenergy.co.ke/orders/:id",
      page_referrer: "https://www.google.com",
    });
    expect(gtag).toHaveBeenNthCalledWith(1, "set", {
      page_location: "https://www.mwaleogreenenergy.co.ke/orders/:id",
      page_referrer: "https://www.google.com",
    });
  });

  it("queues gtag arguments in the format Google processes before its script loads", () => {
    const dataLayer: unknown[] = [];
    vi.stubGlobal("window", { dataLayer, location: { href: "https://www.mwaleogreenenergy.co.ke/contact" }, document: { referrer: "" } });
    trackAnalyticsEvent("phone_click", "G-ABC123");
    expect(dataLayer).toHaveLength(2);
    expect(Array.isArray(dataLayer[0])).toBe(false);
    expect(Array.from(dataLayer[0] as IArguments)).toEqual(["set", { page_location: "https://www.mwaleogreenenergy.co.ke/contact" }]);
    expect(Array.isArray(dataLayer[1])).toBe(false);
    expect(Array.from(dataLayer[1] as IArguments)).toEqual(["event", "phone_click", { page_location: "https://www.mwaleogreenenergy.co.ke/contact" }]);
  });
});

describe("shouldTrackContactSubmission", () => {
  it("counts a successful human submission, not an error or a filled bot trap", () => {
    expect(shouldTrackContactSubmission(true, false)).toBe(true);
    expect(shouldTrackContactSubmission(false, false)).toBe(false);
    expect(shouldTrackContactSubmission(true, true)).toBe(false);
  });
});
