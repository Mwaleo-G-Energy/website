"use client";

import { useEffect } from "react";
import Script from "next/script";
import { captureCampaign, enquiryEventForHref, GA_MEASUREMENT_ID, trackAnalyticsEvent } from "@/lib/analytics";

type AnalyticsTrackerProps = { measurementId?: string };

const AnalyticsTracker = ({ measurementId = GA_MEASUREMENT_ID }: AnalyticsTrackerProps) => {
  useEffect(() => {
    if (!/^G-[A-Z\d]+$/i.test(measurementId)) return;
    captureCampaign(window.location.search);
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const anchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download")) return;
      const eventName = enquiryEventForHref(anchor.href);
      if (eventName) trackAnalyticsEvent(eventName);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [measurementId]);

  if (!/^G-[A-Z\d]+$/i.test(measurementId)) return null;
  return (
    <>
      <Script id="google-analytics-init" strategy="afterInteractive" dangerouslySetInnerHTML={{
        __html: `window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config','${measurementId}');`,
      }} />
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" />
    </>
  );
};

export default AnalyticsTracker;
