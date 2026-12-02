import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/script", () => ({
  default: ({ id, src, dangerouslySetInnerHTML }: { id?: string; src?: string; dangerouslySetInnerHTML?: { __html: string } }) =>
    <span data-script-id={id} data-script-src={src}>{dangerouslySetInnerHTML?.__html}</span>,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/shop",
  useSearchParams: () => new URLSearchParams("type=off-grid&utm_source=google"),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("AnalyticsTracker", () => {
  it("does not add Google scripts when the measurement ID is unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "");
    vi.resetModules();
    const { default: AnalyticsTracker } = await import("@/components/AnalyticsTracker");
    expect(renderToStaticMarkup(<AnalyticsTracker />)).toBe("");
  });

  it("adds the configured tag only for a valid GA4 measurement ID", async () => {
    const { default: AnalyticsTracker } = await import("@/components/AnalyticsTracker");
    const html = renderToStaticMarkup(<AnalyticsTracker measurementId="G-ABC123" />);
    expect(html).toContain("G-ABC123");
    expect(html).toContain("googletagmanager.com/gtag/js?id=G-ABC123");
    expect(html).not.toContain("dataLayer");
  });
});
