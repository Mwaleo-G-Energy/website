import { afterEach, describe, expect, it, vi } from "vitest";
import { campaignParamsFromSearch, enquiryEventForHref, shouldTrackContactSubmission, trackAnalyticsEvent } from "@/lib/analytics";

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
});

describe("enquiryEventForHref", () => {
  it("maps WhatsApp and phone links to separate events", () => {
    expect(enquiryEventForHref("https://wa.me/254717338060?text=product%20details")).toBe("whatsapp_click");
    expect(enquiryEventForHref("https://api.whatsapp.com/send?phone=254717338060")).toBe("whatsapp_click");
    expect(enquiryEventForHref("tel:+254717338060")).toBe("phone_click");
    expect(enquiryEventForHref("mailto:shop@example.com")).toBeNull();
  });
});

describe("trackAnalyticsEvent", () => {
  it("does not send events without a valid GA4 measurement ID", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag });
    trackAnalyticsEvent("whatsapp_click", "");
    expect(gtag).not.toHaveBeenCalled();
  });

  it("sends the event with campaign fields and no link or enquiry details", () => {
    const gtag = vi.fn();
    const store = { getItem: () => JSON.stringify({ campaign_source: "google", campaign_medium: "cpc", campaign_name: "solar" }) };
    vi.stubGlobal("window", { gtag, sessionStorage: store });
    trackAnalyticsEvent("whatsapp_click", "G-ABC123");
    expect(gtag).toHaveBeenCalledWith("event", "whatsapp_click", {
      campaign_source: "google",
      campaign_medium: "cpc",
      campaign_name: "solar",
    });
  });
});

describe("shouldTrackContactSubmission", () => {
  it("counts a successful human submission, not an error or a filled bot trap", () => {
    expect(shouldTrackContactSubmission(true, false)).toBe(true);
    expect(shouldTrackContactSubmission(false, false)).toBe(false);
    expect(shouldTrackContactSubmission(true, true)).toBe(false);
  });
});
