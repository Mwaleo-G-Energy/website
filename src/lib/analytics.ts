export type EnquiryEvent = "whatsapp_click" | "phone_click" | "contact_form_submit";
export type CampaignParams = {
  campaign_source?: string;
  campaign_medium?: string;
  campaign_name?: string;
};

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
const CAMPAIGN_KEY = "mwaleo-analytics-campaign";
const CAMPAIGN_FIELDS = [
  ["utm_source", "campaign_source"],
  ["utm_medium", "campaign_medium"],
  ["utm_campaign", "campaign_name"],
] as const;

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

const validMeasurementId = (value: string): boolean => /^G-[A-Z\d]+$/i.test(value);

const cleanCampaignValue = (value: string | null): string | undefined => {
  if (!value || value.length > 100 || /@|https?:|(?:\+?\d[\d ()-]{7,}\d)/i.test(value)) return undefined;
  const cleaned = value.trim().replace(/[^\w .-]/g, "").replace(/\s+/g, " ");
  return cleaned || undefined;
};

export const campaignParamsFromSearch = (search: string): CampaignParams => {
  const query = new URLSearchParams(search);
  const result: CampaignParams = {};
  for (const [queryKey, eventKey] of CAMPAIGN_FIELDS) {
    const value = cleanCampaignValue(query.get(queryKey));
    if (value) result[eventKey] = value;
  }
  return result;
};

export const enquiryEventForHref = (href: string): EnquiryEvent | null => {
  try {
    const url = new URL(href, "https://mwaleo.invalid");
    if (url.protocol === "tel:") return "phone_click";
    if (url.protocol === "https:" && ["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(url.hostname.toLowerCase())) {
      return "whatsapp_click";
    }
  } catch {
    return null;
  }
  return null;
};

export const captureCampaign = (search: string): void => {
  if (typeof window === "undefined") return;
  const campaign = campaignParamsFromSearch(search);
  if (Object.keys(campaign).length === 0) return;
  try {
    window.sessionStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign));
  } catch {
    // Tracking still works when browser storage is unavailable; campaign fields will be omitted.
  }
};

const savedCampaign = (store: Storage): CampaignParams => {
  try {
    const value = JSON.parse(store.getItem(CAMPAIGN_KEY) ?? "null") as CampaignParams | null;
    if (!value || typeof value !== "object") return {};
    const result: CampaignParams = {};
    for (const key of ["campaign_source", "campaign_medium", "campaign_name"] as const) {
      const candidate = value[key];
      const clean = cleanCampaignValue(typeof candidate === "string" ? candidate : null);
      if (clean) result[key] = clean;
    }
    return result;
  } catch {
    return {};
  }
};

export const trackAnalyticsEvent = (eventName: EnquiryEvent, measurementId = GA_MEASUREMENT_ID): void => {
  if (!validMeasurementId(measurementId) || typeof window === "undefined") return;
  const target = window as AnalyticsWindow;
  target.dataLayer = target.dataLayer ?? [];
  target.gtag = target.gtag ?? ((...args: unknown[]) => target.dataLayer?.push(args));
  let campaign: CampaignParams = {};
  try {
    campaign = savedCampaign(target.sessionStorage);
  } catch {
    // Campaign attribution is optional; the conversion event can still be recorded.
  }
  target.gtag("event", eventName, campaign);
};

export const shouldTrackContactSubmission = (responseOk: boolean, botTrapFilled: boolean): boolean => responseOk && !botTrapFilled;
