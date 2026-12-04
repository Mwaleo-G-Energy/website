import { afterEach, describe, expect, it, vi } from "vitest";
import { campaignParamsFromSearch, enquiryEventForHref, initializeAnalytics, sanitizePageUrl, sanitizeReferrerUrl, shouldTrackContactSubmission, shouldTrackPageView, trackAnalyticsEvent, trackContactSubmissionSafely, trackPageView } from "@/lib/analytics";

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
    expect(campaignParamsFromSearch("?utm_campaign=solar-24-2026-12-01"))
      .toEqual({ campaign_name: "solar-24-2026-12-01" });
    expect(campaignParamsFromSearch("?utm_campaign=solar-12-2026-12-01"))
      .toEqual({ campaign_name: "solar-12-2026-12-01" });
    expect(campaignParamsFromSearch("?utm_campaign=battery-48-2026-12-01"))
      .toEqual({ campaign_name: "battery-48-2026-12-01" });
    expect(campaignParamsFromSearch("?utm_campaign=ivam12048p1g1-2026-12-01"))
      .toEqual({ campaign_name: "ivam12048p1g1-2026-12-01" });
    expect(campaignParamsFromSearch("?utm_campaign=ivcm2012~3024p1g2-2026-12-01"))
      .toEqual({ campaign_name: "ivcm2012~3024p1g2-2026-12-01" });
    expect(campaignParamsFromSearch("?utm_campaign=ivem07-2001-01-23")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=lpbf07-2001-01-23")).toEqual({});
  });

  it.each([
    "spring 2 2026-12-01",
    "winter-2-2026-12-01",
    "phase-3-2026-12-01",
    "battery-48-2026-12-01-sale",
  ])("keeps dated campaign labels without private numbers: %s", (campaign) => {
    expect(campaignParamsFromSearch(`?utm_campaign=${encodeURIComponent(campaign)}`))
      .toEqual({ campaign_name: campaign });
  });

  it("drops a short explicit international number from campaign text", () => {
    expect(campaignParamsFromSearch("?utm_campaign=%2B290-22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=%2B290%2122123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=%2B164-1998-03-12")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=call%2B164-1998-03-12")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=+290-22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=+29022123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=+24762889")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=+290!22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=promo+29022123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=promo+290!!22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=promo+290-+22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=+29022!123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=promo-+290-22123")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=callback%2B33-1998-03-12")).toEqual({});
  });

  it("drops a date-shaped campaign value when its suffix completes a Kenyan phone", () => {
    expect(campaignParamsFromSearch("?utm_campaign=winter-2026-12-01-2"))
      .toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=phone-2026-12-01"))
      .toEqual({});
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?utm_campaign=phone-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(campaignParamsFromSearch("?utm_campaign=archive-33-1998-03-12-3-2026-12-01"))
      .toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=33-1998-03-12-2026-12-01"))
      .toEqual({});
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?utm_campaign=archive-33-1998-03-12-3-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(campaignParamsFromSearch("?utm_campaign=33-1998-03-12-2026-12-01"))
      .toEqual({});
  });

  it.each([
    "0700-000-001-ivem6048-ii-2026-12-01",
    "ivem0700000001-2026-12-01",
    "ivem-07-2001-01-23",
    "ivem-7-2001-01-23",
  ])("drops a phone number from a dated product campaign: %s", (campaign) => {
    expect(campaignParamsFromSearch(`?utm_campaign=${encodeURIComponent(campaign)}`)).toEqual({});
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop?utm_campaign=${encodeURIComponent(campaign)}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it.each([
    "dec-1-2026-to-dec-31-2026",
    "black-friday-2026-50-off-100000",
  ])("keeps non-phone numeric campaign label: %s", (campaign) => {
    expect(campaignParamsFromSearch(`?utm_campaign=${encodeURIComponent(campaign)}`)).toEqual({ campaign_name: campaign });
  });

  it.each(["call-0717338060", "wa-254717338060-promo", "0717/338/060", "0717_338_060", "0717,338,060", "0717:338:060", "0717~338~060", "0717–338–060", "0717-33-80-60", "07173380-60", "2547-17-33-8060", "winter-2026-12-01-0717-338-060", "07!00!000!001", "07📞00📞000📞001", "33\\1998/03/12\\3"]) (
    "drops a phone number embedded in campaign text: %s",
    (campaign) => {
      expect(campaignParamsFromSearch(`?utm_campaign=${encodeURIComponent(campaign)}`)).toEqual({});
    }
  );

  it.each(["0700%252D000%252D001", "steve%2540example.com"]) (
    "drops double-encoded personal campaign data: %s",
    (campaign) => {
      expect(campaignParamsFromSearch(`?utm_campaign=${campaign}`)).toEqual({});
    }
  );

  it("drops personal campaign data encoded through several layers", () => {
    expect(campaignParamsFromSearch("?utm_campaign=person%252525252540example.com")).toEqual({});
    expect(campaignParamsFromSearch("?utm_campaign=person%25252525252525252540example.com")).toEqual({});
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

  it("keeps only safe shop filter dimensions and never sends search text", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?name=personal+model+search&type=off-grid&phase=single&voltage=48&power=8&min=25,000&max=100000&sort=asc+price&page=2&email=private%40example.com"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?search=1&type=off-grid&phase=single&voltage=48&power=8&sort=asc+price&min=25000&max=100000&page=2");
  });

  it("keeps safe listing dimensions from homepage filters too", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/?type=off-grid&phase=single&name=private+search"))
      .toBe("https://www.mwaleogreenenergy.co.ke/?search=1&type=off-grid&phase=single");
  });

  it("keeps approved ad click IDs for conversion attribution", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/inverter?gclid=abc-123&gbraid=gb-456&wbraid=wb_789&srsltid=s-1&email=private%40example.com"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/inverter?gclid=abc-123&gbraid=gb-456&wbraid=wb_789&srsltid=s-1");
  });

  it("drops phone numbers that cross date boundaries in ad click IDs", () => {
    const value = "33-1998-03-12-3-2026-12-01";
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop?gclid=${value}&gbraid=${value}&wbraid=${value}&srsltid=${value}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("drops phone numbers placed in advertising click-ID parameters", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/inverter?gclid=0717338060&wbraid=254-717-338-060"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/inverter");
  });

  it("drops international phone numbers hidden by date-shaped attribution values", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?utm_campaign=%2B33-19980312-3&gclid=33-19980312-3"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290%21/22123?utm_campaign=%2B290%2122123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("drops phone numbers embedded across date-shaped campaign and click-ID values", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?utm_campaign=07-20010123&gclid=07-20010123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("drops phone-shaped values from price filter URLs", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=0717%20338%20060&max=254717338060"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("keeps realistic decimal price filters while rejecting phone-length integer filters", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?max=1234567.50"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=1234567.50");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?max=290000.00"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=290000.00");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?max=290100.00"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=290100.00");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?max=247000.00"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=247000.00");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?max=247100.00"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=247100.00");
  });

  it("drops phone-shaped decimal price filters while keeping a safe decimal", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=07000000.01&max=25000.50"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=25000.50");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=03123456.78&max=25000.50"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=25000.50");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=09123456.78"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("drops an unprefixed Kenyan number split at a price decimal", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=70000000.1&max=25000.50"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=25000.50");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=11000000.1"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=14000000.1"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=20712345&max=201234.56"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=410000.00&max=41000000"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?min=410000.00&max=41000000");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?min=42123.45&max=410000.00"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop?max=410000.00");
  });

  it.each([
    "https://www.mwaleogreenenergy.co.ke/shop/0717338060",
    "https://www.mwaleogreenenergy.co.ke/0717-338-060",
    "https://www.mwaleogreenenergy.co.ke/shop/customer%40example.com",
    "https://www.mwaleogreenenergy.co.ke/shop/person%2525252540example.com",
    "https://www.mwaleogreenenergy.co.ke/shop/person%252525252525252540example.com",
    "https://www.mwaleogreenenergy.co.ke/shop/0700/person%25252525252525252525252f/000/001",
  ])("redacts personal-looking path segments: %s", (url) => {
    expect(sanitizePageUrl(url)).toContain(":redacted");
  });

  it("redacts phone numbers split across path segments while keeping safe filters", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/0700/000/001?type=off-grid"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted?type=off-grid");
  });

  it("redacts unusually long paths before scanning them", () => {
    const path = "/shop/" + "0700/000/001/".repeat(30);
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}?utm_campaign=safe`))
      .toBe("https://www.mwaleogreenenergy.co.ke/:redacted");
    const dateHeavyPath = "/shop/" + "2026-12-01-".repeat(185);
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${dateHeavyPath}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/:redacted");
    const mediumDateHeavyPath = "/shop/" + "2026-12-01-".repeat(23);
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${mediumDateHeavyPath}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/:redacted");
  });

  it("redacts the whole path when an unresolved encoding could split a phone number", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/0700/person%25252525252525252525252f/000/001"))
      .toBe("https://www.mwaleogreenenergy.co.ke/:redacted");
  });

  it("continues to redact international numbers in a path segment", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B44-20-7946-0123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each([
    "/%2B33/1998/03/12/3",
    "/00/33/1998/03/12/3",
    "/44/20/7946/0123",
    "/44/20/7946/012/3",
  ])("redacts phone numbers split across path segments: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each([
    "/%2B33/19980312/3",
    "/%2B33/1998-03-12/3",
    "/phone%2B33/1998/03/12/3",
    "/33/1998/03/12/3",
  ])("redacts an explicit international phone even when its digits resemble a date: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("keeps a product slug with a plus sign and a calendar date", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/battery+2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/battery+2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/solar-kit-5kW+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/solar-kit-5kW+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+48-2026-12-01/2/54/717/338/060"))
      .not.toContain("/2/54/717/338/060");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/wall+48-2026-12-01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B29022123%2Fivem%2B48-2026-12-01"))
      .not.toContain("29022123");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/call/ivem+33-1998-03-12/3"))
      .not.toContain("1998-03-12");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/0700-000-001-ivem+48-2026-12-01"))
      .not.toContain("0700-000-001");
  });

  it("redacts compact-date phone fragments after the matched date", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712/1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712//1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712%2F1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712;1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712;/1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712/;/1234/5678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("keeps a safe date after a redacted international phone path", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B33/1998/03/12/3/2026/12/01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted/2026/12/01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026-12-01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/12/01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/12/07/1234/5678"))
      .not.toContain("/2026/12/07");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/07/12/345/678"))
      .not.toContain("/2026/07/12/345");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/07/12/345/%21678"))
      .not.toContain("/2026/07/12/345");
    for (const suffix of ["%21%2B29022123", "%21%2B24762889", "%21%2B33612345678"]) {
      expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/12/01${suffix}`))
        .not.toContain(suffix.replace(/%21%2B/i, ""));
    }
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/12-01%21%2B29022123"))
      .not.toContain("29022123");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026-12/01%21%2B29022123"))
      .not.toContain("29022123");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/2026/12/01/345/%21678"))
      .not.toContain("/2026/12/01/345");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/2026/07/12/345/%21678"))
      .not.toContain("/2026/07/12/345");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712/3"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/20260712/345/678"))
      .not.toContain("20260712/345");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026/07-12/345/678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/22123/2026-07/12/345/678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    const mixedSegment = sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B33/1998/03/12/3/2026/12/01%2F0700-000-001");
    expect(mixedSegment).not.toContain("0700-000-001");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B33/1998/03/12/3/2026/12/01%2Fprivate%40example.com"))
      .not.toContain("private");
  });

  it.each([
    "/49/2026/12/01/23",
    "/phone1+49/2031/01/23/4",
    "/2%2B49/2026/12/01/23",
  ])("redacts date-shaped German phone numbers split across path segments: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each([
    "/%2B290/22123",
    "/%2B290%21/22123",
    "/%2B247/62889",
    "/%2B33%5C1998/03/12%5C3",
    "/%2B33~1998/03/12~3",
    "/33~1998/03/12~3",
  ])("redacts short and separated explicit international numbers: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each(["/shop/%2B164-1998-03-12", "/shop/%2B134/1998/03/12", "/shop/call%2B164/1998/03/12", "/shop/tel%2B164/1998/03/12", "/shop/callback%2B33-1998-03-12/3", "/shop/callus%2B164-1998-03-12"])("redacts international numbers before date-shaped values: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each(["/shop/promo%2B33-2026-12-01/2", "/shop/quote%2B164-1998-03-12", "/shop/promo-IVEM%2B12-2026-12-01/2", "/shop/quote-wall%2B12-2026-12-01/2", "/shop/call-IVEM%2B12-2026-12-01/2", "/shop/promo/IVEM%2B12-2026-12-01/2", "/shop/quote/wall%2B12-2026-12-01/2", "/shop/promo.-IVEM-ii%2B12-2026-12-01/2", "/shop/tel%3A/IVEM%2B12-2026-12-01/2", "/shop/whatsapp%21/IVEM%2B12-2026-12-01/2", "/shop/tel%3A/IVEM%2B12-2026-12-01/2", "/shop/IVEM%2B12-2026-12-01/2/!34567"])("redacts phone numbers disguised as campaign labels: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`)).not.toMatch(/\d{8,}/);
  });

  it.each([
    ["/shop/164/1998/03/12", "/shop/:redacted"],
    ["/shop/phone/164/1998-03-12", "/shop/phone/:redacted"],
  ])("redacts unprefixed North American numbers before dates: %s", (path, expected) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(`https://www.mwaleogreenenergy.co.ke${expected}`);
  });

  it.each(["/3/3/1998/03/12/3", "/4/9/2026/12/01/23"])("redacts country codes split across path segments: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("preserves a calendar date after a non-phone numeric route", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/44/999/9999/2026/12/01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted/2026/12/01");
  });

  it("keeps a bare slash-separated calendar date in a path", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/1998/03/12"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/1998/03/12");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/1998/03/12/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/1998/03/12/123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it.each([
    ["/shop/%2B254/717/338/060/2", "/shop/:redacted/2"],
    ["/shop/700/000/001/222", "/shop/:redacted/222"],
    ["/shop/120/123/456/2", "/shop/:redacted/2"],
    ["/shop/20/712/3456/2", "/shop/:redacted/2"],
    ["/shop/%2B254717338060/2", "/shop/:redacted/2"],
  ])("preserves a numeric route suffix after a complete Kenyan phone: %s", (path, expectedPath) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(`https://www.mwaleogreenenergy.co.ke${expectedPath}`);
  });

  it.each([
    "/archive/2026/12/01/2",
    "/archive/2025/06/15/2",
    "/archive/1998/03/12/2/notes",
    "/archive/1998/03/12/123-release",
    "/archive/1998/03/12/2notes",
    "/archive/1998/03/12/4-notes",
    "/archive/1998/03/12/4/notes",
  ])("redacts a phone-shaped date with a numeric route suffix: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(path.endsWith("/notes")
        ? "https://www.mwaleogreenenergy.co.ke/archive/:redacted/notes"
        : "https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it.each([
    "/archive/2071/01/23/4",
    "/archive/2026%2F12%2F01/2",
    "/archive/2026/12/01%2F2",
    "/shop/archive/2071/01/23/4",
    "/shop/archive/2026/12/01/2",
    "/archive/releases/2026/12/01/2",
    "/archive/releases/2026/12/01/23",
    "/archive/releases/1998/03/12/23",
    "/archive/2026/12/01/2/releases/2026/12/01/2",
  ])("redacts future or nested archive-shaped phone paths: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toContain(":redacted");
  });

  it.each([
    ["/shop/archive/1998/03/12//123", "/shop/archive/:redacted"],
    ["/shop/1998/03/12//123", "/shop/:redacted"],
    ["/shop/1998/03/12/3456", "/shop/:redacted"],
    ["/shop/1998/03/12-4", "/shop/:redacted"],
    ["/shop/1998%2F03%2F12%2F1%2023", "/shop/:redacted"],
    ["/shop/1998/03/12/1%2023", "/shop/:redacted"],
    ["/shop/1998/03/12/12-3", "/shop/:redacted"],
    ["/shop/1998/03/12-123", "/shop/:redacted"],
  ])("redacts long or separated phone-shaped date suffixes: %s", (path, expectedPath) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(`https://www.mwaleogreenenergy.co.ke${expectedPath}`);
  });

  it.each([
    ["/call/phone/2026/12/01/2", "/call/phone/:redacted"],
    ["/shop/1/2026/12/01/23", "/shop/:redacted"],
    ["/shop/phone%2F2026/12/01/2", "/shop/:redacted"],
    ["/shop/contact-us/2026/12/01/2", "/shop/contact-us/:redacted"],
    ["/shop/wa/2026/12/01/2", "/shop/wa/:redacted"],
    ["/shop/call.me/2026/12/01/2", "/shop/call.me/:redacted"],
    ["/shop/whatsapp/me/2026/12/01/2", "/shop/whatsapp/me/:redacted"],
    ["/shop/callback/2026/12/01/2", "/shop/callback/:redacted"],
    ["/shop/callus/2026/12/01/2", "/shop/callus/:redacted"],
    ["/shop/wa/2026/12/01", "/shop/wa/:redacted"],
    ["/shop/call/2026/12/01", "/shop/call/:redacted"],
    ["/shop/call/2026-12-01", "/shop/call/:redacted"],
    ["/shop/phone/20260123", "/shop/phone/:redacted"],
    ["/shop/phone/1998-03-12/3", "/shop/phone/:redacted"],
    ["/shop/call-me/2026/12/01", "/shop/call-me/:redacted"],
    ["/shop/phone/2026/12-01", "/shop/phone/:redacted"],
    ["/shop/phone-number/2026/12/01", "/shop/phone-number/:redacted"],
    ["/shop/phone_number/2026/12/01/2", "/shop/phone_number/:redacted"],
    ["/shop/contact-number/2026/12/01/2", "/shop/contact-number/:redacted"],
    ["/shop/wa.me/2026/12/01/2", "/shop/wa.me/:redacted"],
    ["/shop/phone_number/2026/12/01/2", "/shop/phone_number/:redacted"],
    ["/shop/contact-number/2026/12/01/2", "/shop/contact-number/:redacted"],
    ["/shop/wa.me/2026/12/01/2", "/shop/wa.me/:redacted"],
    ["/shop/phone/v2026/12/01", "/shop/phone/:redacted"],
    ["/shop/phone/2026/12/01!2", "/shop/phone/:redacted"],
    ["/shop/phone/2026/12/01!/2", "/shop/phone/:redacted"],
    ["/shop/phone/1998/03/12/12345", "/shop/phone/:redacted"],
    ["/phone%21/2026/12/01/23", "/phone%21/:redacted"],
    ["/shop/whatsapp%3A/2026/12/01/23", "/shop/whatsapp%3A/:redacted"],
    ["/phone%21/%2B290/22123/2026/12/01/23", "/phone%21/:redacted"],
    ["/shop/phone%3A/2026/12/01/2", "/shop/phone%3A/:redacted"],
    ["/shop/call%21/2026/12/01/2", "/shop/call%21/:redacted"],
    ["/shop/contact%21/2026/12/01/2", "/shop/contact%21/:redacted"],
    ["/shop/phone%21%21/2026/12/01/2", "/shop/phone%21%21/:redacted"],
    ["/shop/phone_number%3A/2026/12/01/2", "/shop/phone_number%3A/:redacted"],
    ["/shop/telephone-number/2026/12/01/2", "/shop/telephone-number/:redacted"],
    ["/shop/whatsapp-number/2026/12/01/2", "/shop/whatsapp-number/:redacted"],
    ["/shop/callback%21/2026/12/01/2", "/shop/callback%21/:redacted"],
    ["/shop/contact-number%21/2026/12/01/2", "/shop/contact-number%21/:redacted"],
    ["/shop/phone%3D/1998/03/12/2", "/shop/phone%3D/:redacted"],
    ["/shop/phone;/2026/12/01/2", "/shop/phone;/:redacted"],
    ["/shop/contact_number=/2026/12/01/2", "/shop/contact_number=/:redacted"],
    ["/shop/phone=1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone;1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone;1998/03/12;/2", "/shop/:redacted"],
    ["/shop/whatsapp_number=1998/03/12/2", "/shop/:redacted"],
    ["/shop/telephone_number=1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone-1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone%201998/03/12/2", "/shop/:redacted"],
    ["/shop/phone.1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone=1998-03/12/2", "/shop/:redacted"],
    ["/shop/phone%281998/03/12/2", "/shop/:redacted"],
    ["/shop/phone_1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone%20number%3D1998/03/12/2", "/shop/:redacted"],
    ["/shop/telephone%20number%3D1998/03/12/2", "/shop/:redacted"],
    ["/shop/phone-number=1998-03-12/;/2", "/shop/:redacted"],
    ["/shop/phone__number/1998/03/12/2", "/shop/phone__number/:redacted"],
    ["/shop/phoneNumber/1998/03/12/2", "/shop/phoneNumber/:redacted"],
    ["/shop/telephoneNumber=1998/03/12/2", "/shop/:redacted"],
    ["/shop/phoneNumber=0/1989/03/12/2", "/shop/:redacted"],
    ["/shop/phone%20%20number!/1998/03/12/2", "/shop/phone%20%20number!/:redacted"],
    ["/shop/call_me/1998/03/12/2", "/shop/call_me/:redacted"],
    ["/shop/contact%20us/1998/03/12/2", "/shop/contact%20us/:redacted"],
    ["/shop/whatsapp.number/1998/03/12/2", "/shop/whatsapp.number/:redacted"],
    ["/shop/mobile_number=1998/03/12/2", "/shop/:redacted"],
    ["/shop/mobile-number/1998/03/12/2", "/shop/mobile-number/:redacted"],
    ["/shop/mobile-number/2026/12/01/23", "/shop/mobile-number/:redacted"],
    ["/shop/0-1926/06/15/55", "/shop/:redacted"],
    ["/shop/0-1926-06/15/55", "/shop/:redacted"],
    ["/shop/0-19260615/55", "/shop/:redacted"],
    ["/shop/0-1926/06-15/55", "/shop/:redacted"],
    ["/shop/32/1998/03/12", "/shop/:redacted"],
    ["/shop/256/2026/12/01", "/shop/:redacted"],
    ["/shop/32//1998/03/12", "/shop/:redacted"],
    ["/shop/32%20/1998/03/12", "/shop/:redacted"],
    ["/shop/32%2F/1998/03/12", "/shop/:redacted"],
    ["/shop/32%20%2F1998%2F03%2F12", "/shop/:redacted"],
    ["/shop/32%2F%2F1998%2F03%2F12", "/shop/:redacted"],
    ["/shop/32/%201998/03/12", "/shop/:redacted"],
    ["/shop/32/%C2%A01998/03/12", "/shop/:redacted"],
    ["/shop/32/%25201998/03/12", "/shop/:redacted"],
    ["/shop/09/%201998-03-12", "/shop/:redacted"],
    ["/shop/03/%2019980312", "/shop/:redacted"],
    ["/shop/%2B254/717/338/060/32/%201998/03/12", "/shop/:redacted"],
    ["/shop/%2B254/717/338/060/32/1998/03/12", "/shop/:redacted"],
    ["/shop/00254/717/338/060/32/1998/03/12", "/shop/:redacted"],
    ["/shop/%2B254717338060/32/1998/03/12", "/shop/:redacted"],
    ["/shop/0700000001/345678/90", "/shop/:redacted"],
    ["/shop/0700000001/290/22123", "/shop/:redacted"],
    ["/shop/2071/01/23/4", "/shop/:redacted"],
    ["/shop/%2B290/22123/2071/01/23/4", "/shop/:redacted"],
    ["/shop/label;phone=/2026/12/01/2", "/shop/label;phone=/:redacted"],
    ["/shop/filter;phone=/2026/12/01/2", "/shop/filter;phone=/:redacted"],
    ["/shop/mobile/2026/12/01/2", "/shop/mobile/:redacted"],
    ["/shop/sms/2026/12/01/2", "/shop/sms/:redacted"],
    ["/shop/phone/a/b/c/2026/12/01", "/shop/phone/a/b/c/:redacted"],
  ])("redacts phone-shaped date routes in contact or numeric contexts: %s", (path, expectedPath) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(`https://www.mwaleogreenenergy.co.ke${expectedPath}`);
  });

  it.each([
    "/archive/calligraphy/1998/03/12",
    "/archive/telephone-history/1998/03/12",
  ])("keeps dated archive slugs with ordinary words: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe(`https://www.mwaleogreenenergy.co.ke${path}`);
  });

  it("redacts numeric archive suffixes that complete a phone-shaped date", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/2025/06/15/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it("keeps dated product slugs with non-phone specs", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/battery-48v-100ah-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/battery-48v-100ah-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/solar-battery-kit-3-5kw-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/solar-battery-kit-3-5kw-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/solar-battery-kit-3.5kw-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/solar-battery-kit-3.5kw-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/ivam12048p1g1-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/ivam12048p1g1-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/ivcm2012~3024p1g2-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/ivcm2012~3024p1g2-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/battery-51.2v-100ah-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/battery-51.2v-100ah-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem6048-ii.2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem6048-ii.2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem-07-2001-01-23"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/ivem-０７-2001-01-23"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/solar-kit-5kW-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/solar-kit-5kW-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem-6048-ii-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem-6048-ii-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivgm5kW-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivgm5kW-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem3kw-lv-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem3kw-lv-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem5kw-lv-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem5kw-lv-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivcm1012-3024-pro-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivcm1012-3024-pro-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/lpbf48100-m-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/lpbf48100-m-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-solar-lpbf48100-m-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-solar-lpbf48100-m-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/off-grid-inverter-5kW-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/off-grid-inverter-5kW-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/home-backup-kit-5kW-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/home-backup-kit-5kW-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/3kw-home-backup-kit-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/3kw-home-backup-kit-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/battery-48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/battery-48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-solar-ivem-6048-ii-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-solar-ivem-6048-ii-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem6048-ii-felicity-solar-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem6048-ii-felicity-solar-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/ivem8-12048-ii-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/ivem8-12048-ii-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/lithium-battery+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/lithium-battery+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/product/lithium-battery-48v-2026/12/02"))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/lithium-battery-48v-2026/12/02");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/off-grid-inverter+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/off-grid-inverter+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem8~12048-ii+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem8~12048-ii+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5048-salv+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5048-salv+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+12-2026-12-01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem+24-2026-12-01/23"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/ivem%2B12/1998/03/12/ext3"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted/ext3");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem8~12048-ii-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem8~12048-ii-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5048-salv-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5048-salv-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5kw-lv-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5kw-lv-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivam12048p1g1+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivam12048p1g1+48-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5kw-lv+48-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/felicity-ivem3~5kw-lv+48-2026-12-01");
  });

  it.each([
    "/product/ivcm0700000001-2026-12-01",
    "/product/ivcm0700-2026-12-01",
    "/product/ivem6048-ii-0717338060-2026-12-01",
    "/product/ivgm5k0700000001-2026-12-01",
    "/product/lpbf700000001-2026-12-01",
    "/product/ivem41-222-3456-2026-12-01",
  ])("redacts phone-like digits in unverified dated product prefixes: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke${path}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/product/:redacted");
  });

  it.each([
    "ivcm0700000001-2026-12-01",
    "ivcm0700-2026-12-01",
    "ivem6048-ii-0717338060-2026-12-01",
    "ivgm5k0700000001-2026-12-01",
    "lpbf700000001-2026-12-01",
    "ivem41-222-3456-2026-12-01",
  ])("drops phone-like campaign values with unverified product prefixes: %s", (campaign) => {
    expect(campaignParamsFromSearch(`?utm_campaign=${encodeURIComponent(campaign)}`)).toEqual({});
  });

  it.each([
    "21255501.23",
    "33199803.12",
    "247628.89",
    "290221.23",
    "290512.34",
    "290612.34",
    "29081.23",
  ])("drops international phone numbers split across price decimals: %s", (price) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop?max=${price}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("redacts Tristan da Cunha phone numbers in paths and campaign values", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/%2B290/8123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(campaignParamsFromSearch("?utm_campaign=%2B2908123")).toEqual({});
  });

  it("normalizes decimal digits in newer Unicode blocks before phone checks", () => {
    const garayPhone = String.fromCodePoint(...[0x10d40, 0x10d47, 0x10d40, 0x10d40, 0x10d40, 0x10d40, 0x10d40, 0x10d40, 0x10d40, 0x10d41]);
    const newTaiLuePhone = String.fromCodePoint(...[0x116d0, 0x116d7, 0x116d0, 0x116d0, 0x116d0, 0x116d0, 0x116d0, 0x116d0, 0x116d0, 0x116d1]);
    const adjacentNewTaiLuePhone = String.fromCodePoint(...[0x116da, 0x116e1, 0x116da, 0x116da, 0x116da, 0x116da, 0x116da, 0x116da, 0x116da, 0x116db]);
    const newerUnicodePhone = String.fromCodePoint(...[0x11bf0, 0x11bf7, 0x11bf0, 0x11bf0, 0x11bf0, 0x11bf0, 0x11bf0, 0x11bf0, 0x11bf0, 0x11bf1]);
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${garayPhone}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${newTaiLuePhone}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${adjacentNewTaiLuePhone}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${newerUnicodePhone}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it.each([
    "https://www.mwaleogreenenergy.co.ke/shop/07/2001/01/23",
    "https://www.mwaleogreenenergy.co.ke/shop/07/20010123",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%E2%80%8B000%E2%80%8B001",
    "https://www.mwaleogreenenergy.co.ke/shop/0/7/2001/01/23",
    "https://www.mwaleogreenenergy.co.ke/shop/254/7/20010123",
    "https://www.mwaleogreenenergy.co.ke/shop/tel-07-2001-01-23",
    "https://www.mwaleogreenenergy.co.ke/shop/07-20010123",
    "https://www.mwaleogreenenergy.co.ke/shop/%2B254(7)2001-01-23",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%E2%80%8C000%E2%80%8D001",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%E2%81%A0000%E2%81%A0001",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%25252D000%25252D001",
    "https://www.mwaleogreenenergy.co.ke/shop/700000001",
    "https://www.mwaleogreenenergy.co.ke/shop/700-000-001",
    "https://www.mwaleogreenenergy.co.ke/shop/00254700000001",
    "https://www.mwaleogreenenergy.co.ke/shop/00254-700-000-001",
    "https://www.mwaleogreenenergy.co.ke/shop/2/5/4700/000/001",
    "https://www.mwaleogreenenergy.co.ke/shop/1/100/000/01",
    "https://www.mwaleogreenenergy.co.ke/shop/140/000/001",
    "https://www.mwaleogreenenergy.co.ke/shop/120/123/456",
    "https://www.mwaleogreenenergy.co.ke/shop/130/123/456",
    "https://www.mwaleogreenenergy.co.ke/shop/65202/1234",
    "https://www.mwaleogreenenergy.co.ke/shop/000254700000001",
    "https://www.mwaleogreenenergy.co.ke/shop/0700-000-001123",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%E2%80%AE000%E2%80%AC001",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%E2%81%A6000%E2%81%A9001",
    "https://www.mwaleogreenenergy.co.ke/shop/0700%5C000%5C001",
    "https://www.mwaleogreenenergy.co.ke/shop/0121~496~0000",
    "https://www.mwaleogreenenergy.co.ke/shop/0121%5C496%5C0000",
    "https://www.mwaleogreenenergy.co.ke/shop/0160~1234567",
  ])("redacts phone digits split by date-shaped path pieces or invisible separators: %s", (url) => {
    expect(sanitizePageUrl(url)).toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts a phone after a separate numeric path segment", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/12/07/2001/01/23"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts a phone even when another numeric segment follows it", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/700/000/001/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted/2");
  });

  it("continues scanning after an overlapping number inside a path segment", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/02-5555-555-07/000/000/01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts every overlapping candidate around a date-shaped phone suffix", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/02/07/2001/01/23"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts a phone beginning inside a date-shaped path segment", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/2026/07/20/000/001"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts an unprefixed Nairobi fixed-line number split across path pieces", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/20/712/3456"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it.each([
    "https://www.mwaleogreenenergy.co.ke/archive/020/123/456",
    "https://www.mwaleogreenenergy.co.ke/archive/0/20/123/456",
    "https://www.mwaleogreenenergy.co.ke/archive/254/20/123/456",
    "https://www.mwaleogreenenergy.co.ke/archive/41/222/3456",
  ])("redacts an 8-digit Nairobi fixed line with a dialing prefix: %s", (url) => {
    expect(sanitizePageUrl(url)).toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it("redacts a Kenyan phone that overlaps a calendar date and its suffix", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/call/phone-2031/01/23/4"))
      .toBe("https://www.mwaleogreenenergy.co.ke/call/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop?gclid=2031-01-23-4&utm_campaign=2031-01-23-4"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop");
  });

  it("keeps a date-shaped suffix intact until the full adjacent phone is checked", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/0/2026/12/01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("redacts a phone prefix next to a date without treating the date slugs as phone data", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/shop/0700/2026/12/01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted/01");
  });

  it.each([
    "https://www.mwaleogreenenergy.co.ke/shop/7/2001/01/23",
    "https://www.mwaleogreenenergy.co.ke/shop/7-20010123",
  ])("redacts a Kenyan mobile number using the national number format: %s", (url) => {
    expect(sanitizePageUrl(url)).toContain("/shop/:redacted");
  });

  it.each([
    "0700/000_001",
    "0700/000%2F001",
    "25470123/4567",
    "tel-0700/000/001",
    "0700/000%2F001-solar",
    "0700%2D000%2D001%FF",
    "0700–000–001",
    "0700−000−001",
    "0700－000－001",
    "0700%252D000%252D001",
    "0700\u3000000\u3000001",
    "0700\u205f000\u205f001",
    "0700\u2028000\u2028001",
  ])("redacts phone numbers embedded in path segments: %s", (path) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${path}?type=off-grid`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted?type=off-grid");
  });

  it.each([
    "٠٧٠٠-٠٠٠-٠٠١",
    "۰۷۰۰-۰۰۰-۰۰۱",
  ])("redacts phone numbers written with Unicode decimal digits: %s", (phone) => {
    expect(sanitizePageUrl(`https://www.mwaleogreenenergy.co.ke/shop/${phone}`))
      .toBe("https://www.mwaleogreenenergy.co.ke/shop/:redacted");
  });

  it("keeps bare dates but redacts date-shaped paths that complete a phone", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/release-2026-12-01"))
      .toBe("https://www.mwaleogreenenergy.co.ke/release-2026-12-01");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/release-2026-12-01-2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/release-2026-12-01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/release-2026-12-01%2F2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/release-2026%252F12%252F01%252F2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/v2026/12/01/2"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/releases/2026/01/01/123456"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/releases/:redacted");
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/archive/release-2026-12-01-12345678"))
      .toBe("https://www.mwaleogreenenergy.co.ke/archive/:redacted");
  });

  it("removes order IDs from page paths before sending them to analytics", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/orders/private-order-id?secret=123"))
      .toBe("https://www.mwaleogreenenergy.co.ke/orders/:id");
  });

  it("redacts phone digits that continue after an order ID segment", () => {
    expect(sanitizePageUrl("https://www.mwaleogreenenergy.co.ke/orders/0700/000/001"))
      .toBe("https://www.mwaleogreenenergy.co.ke/orders/:redacted");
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
    expect(sanitizeReferrerUrl("https://website-preview.vercel.app/shop?name=private", "https://website-preview.vercel.app"))
      .toBe("https://website-preview.vercel.app/shop?search=1");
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
    });
    expect(gtag).toHaveBeenNthCalledWith(2, "event", "whatsapp_click", {
      page_location: "https://www.mwaleogreenenergy.co.ke/shop?utm_source=google&utm_medium=cpc&utm_campaign=solar",
    });
  });

  it("does not replace the in-app page referrer with the original external referrer", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      gtag,
      location: { href: "https://www.mwaleogreenenergy.co.ke/product/inverter" },
      document: { referrer: "https://www.google.com" },
    });
    trackPageView("https://www.mwaleogreenenergy.co.ke/shop", "https://www.google.com", "G-ABC123");
    trackPageView("https://www.mwaleogreenenergy.co.ke/product/inverter", "https://www.mwaleogreenenergy.co.ke/shop", "G-ABC123");
    trackAnalyticsEvent("whatsapp_click", "G-ABC123");
    expect(gtag).toHaveBeenNthCalledWith(5, "set", {
      page_location: "https://www.mwaleogreenenergy.co.ke/product/inverter",
    });
    expect(gtag).toHaveBeenNthCalledWith(6, "event", "whatsapp_click", {
      page_location: "https://www.mwaleogreenenergy.co.ke/product/inverter",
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
  it("skips duplicate sanitized page locations", () => {
    const previous = "https://www.mwaleogreenenergy.co.ke/shop?search=1";
    expect(shouldTrackPageView(previous, previous)).toBe(false);
    expect(shouldTrackPageView(previous, "https://www.mwaleogreenenergy.co.ke/shop?search=1&page=2")).toBe(true);
    expect(shouldTrackPageView(previous, undefined)).toBe(false);
  });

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

describe("trackContactSubmissionSafely", () => {
  it("does not let analytics failures turn a successful form response into an error", () => {
    const track = vi.fn(() => { throw new Error("blocked"); });
    expect(() => trackContactSubmissionSafely(true, false, track)).not.toThrow();
    expect(track).toHaveBeenCalledOnce();
  });

  it("does not track failed or trapped submissions", () => {
    const track = vi.fn();
    trackContactSubmissionSafely(false, false, track);
    trackContactSubmissionSafely(true, true, track);
    expect(track).not.toHaveBeenCalled();
  });
});
