"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { enquiryEventForHref, GA_MEASUREMENT_ID, initializeAnalytics, sanitizePageUrl, shouldTrackPageView, trackAnalyticsEvent, trackPageView, validMeasurementId } from "@/lib/analytics";

type AnalyticsTrackerProps = { measurementId?: string };

const AnalyticsTracker = ({ measurementId = GA_MEASUREMENT_ID }: AnalyticsTrackerProps) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ?? "";
  const previousPage = useRef<string>();

  useEffect(() => {
    if (!validMeasurementId(measurementId)) return;
    initializeAnalytics(measurementId);
    const pageUrl = window.location.href;
    const sanitizedPageUrl = sanitizePageUrl(pageUrl);
    if (!shouldTrackPageView(previousPage.current, sanitizedPageUrl)) return;
    trackPageView(pageUrl, previousPage.current ?? document.referrer, measurementId);
    previousPage.current = sanitizedPageUrl;
  }, [measurementId, pathname, search]);

  useEffect(() => {
    if (!validMeasurementId(measurementId)) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.type === "auxclick" && event.button !== 1) return;
      const anchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href) return;
      const eventName = enquiryEventForHref(href);
      if (!eventName) return;
      trackAnalyticsEvent(eventName, measurementId);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [measurementId]);

  if (!validMeasurementId(measurementId)) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" />
    </>
  );
};

export default AnalyticsTracker;
