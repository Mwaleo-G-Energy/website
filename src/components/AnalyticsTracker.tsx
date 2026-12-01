"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { enquiryEventForHref, GA_MEASUREMENT_ID, trackAnalyticsEvent, trackPageView } from "@/lib/analytics";

type AnalyticsTrackerProps = { measurementId?: string };

const AnalyticsTracker = ({ measurementId = GA_MEASUREMENT_ID }: AnalyticsTrackerProps) => {
  const pathname = usePathname();
  const previousPage = useRef<string>();

  useEffect(() => {
    if (!/^G-[A-Z\d]+$/i.test(measurementId)) return;
    const pageUrl = window.location.href;
    trackPageView(pageUrl, previousPage.current ?? document.referrer, measurementId);
    previousPage.current = pageUrl;
  }, [measurementId, pathname]);

  useEffect(() => {
    if (!/^G-[A-Z\d]+$/i.test(measurementId)) return;
    let lastEvent: { name: string; at: number } | null = null;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.type === "auxclick" && event.button !== 1) return;
      const anchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download")) return;
      const eventName = enquiryEventForHref(anchor.href);
      if (!eventName) return;
      const now = Date.now();
      if (lastEvent?.name === eventName && now - lastEvent.at < 1_000) return;
      lastEvent = { name: eventName, at: now };
      trackAnalyticsEvent(eventName, measurementId);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [measurementId]);

  if (!/^G-[A-Z\d]+$/i.test(measurementId)) return null;
  return (
    <>
      <Script id="google-analytics-init" strategy="afterInteractive" dangerouslySetInnerHTML={{
        __html: `window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config','${measurementId}',{send_page_view:false});`,
      }} />
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" />
    </>
  );
};

export default AnalyticsTracker;
