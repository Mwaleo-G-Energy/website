import { SITE_URL } from "@/lib/site";

export type EnquiryEvent = "whatsapp_click" | "phone_click" | "contact_form_submit";
export type CampaignParams = {
  campaign_source?: string;
  campaign_medium?: string;
  campaign_name?: string;
};

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
const CAMPAIGN_FIELDS = [
  ["utm_source", "campaign_source"],
  ["utm_medium", "campaign_medium"],
  ["utm_campaign", "campaign_name"],
] as const;

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __mwaleoAnalyticsMeasurementId?: string;
};

export const validMeasurementId = (value: string): boolean => /^G-[A-Z\d]+$/i.test(value);

const isCalendarDate = (year: number, month: number, day: number): boolean => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1900 && year <= 2100 && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const decimalDigitBlockStarts = [
  0x0030, 0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6,
  0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0,
  0xff10, 0x104a0, 0x10d30, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650,
  0x10d40, 0x116c0, 0x116d0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60, 0x16ac0,
  0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6, 0x1e140, 0x1e2f0, 0x1e4f0, 0x1e5f1,
  0x1e950, 0x1fbf0,
];
const decimalDigitPattern = /\p{Nd}/u;

const normalizeDecimalDigits = (value: string): string => value.replace(/\p{Nd}/gu, (digit) => {
  const codePoint = digit.codePointAt(0) ?? 0;
  const zero = decimalDigitBlockStarts.find((start) => codePoint >= start && codePoint < start + 10);
  if (zero !== undefined) return String(codePoint - zero);
  let contiguousDigitRunStart = codePoint;
  while (contiguousDigitRunStart > 0
    && decimalDigitPattern.test(String.fromCodePoint(contiguousDigitRunStart - 1))) contiguousDigitRunStart -= 1;
  return String((codePoint - contiguousDigitRunStart) % 10);
});

const parseCalendarDateSegment = (value: string): [number, number, number] | undefined => {
  const separated = /^[^A-Za-z0-9]*(\d{4})[-/](\d{2})[-/](\d{2})(?:[^A-Za-z0-9]*\d+)*[^A-Za-z0-9]*$/.exec(value);
  const compact = /^[^A-Za-z0-9]*(\d{4})(\d{2})(\d{2})[^A-Za-z0-9]*$/.exec(value);
  const match = separated ?? compact;
  if (!match) return undefined;
  const parts: [number, number, number] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return isCalendarDate(...parts) ? parts : undefined;
};

type CalendarDatePathMatch = { date: [number, number, number]; endIndex: number };

const calendarDatePathAt = (parts: string[], index: number): CalendarDatePathMatch | undefined => {
  const single = parseCalendarDateSegment(parts[index] ?? "");
  if (single) return { date: single, endIndex: index + 1 };
  const plainYear = /^[^A-Za-z0-9]*(\d{4})[^A-Za-z0-9]*$/.exec(parts[index] ?? "");
  const versionYear = /^v[^A-Za-z0-9]*(\d{4})[^A-Za-z0-9]*$/i.exec(parts[index] ?? "");
  const year = plainYear ? Number(plainYear[1]) : versionYear ? Number(versionYear[1]) : undefined;
  if (year !== undefined) {
    const monthDay = /^[^A-Za-z0-9]*(\d{2})[-/](\d{2})(?:[^A-Za-z0-9]*\d+)*[^A-Za-z0-9]*$/.exec(parts[index + 1] ?? "");
    if (monthDay) {
      const date: [number, number, number] = [year, Number(monthDay[1]), Number(monthDay[2])];
      if (isCalendarDate(...date)) return { date, endIndex: index + 2 };
    }
    const monthMatch = /^[^A-Za-z0-9]*(\d{2})[^A-Za-z0-9]*$/.exec(parts[index + 1] ?? "");
    const month = monthMatch ? Number(monthMatch[1]) : undefined;
    const dayMatch = /^[^A-Za-z0-9]*(\d{2})(?:[^A-Za-z0-9]*\d+)*[^A-Za-z0-9]*$/.exec(parts[index + 2] ?? "");
    const day = dayMatch ? Number(dayMatch[1]) : undefined;
    if (month !== undefined && day !== undefined && isCalendarDate(year, month, day)) {
      return { date: [year, month, day], endIndex: index + 3 };
    }
  }
  const yearMonth = /^[^A-Za-z0-9]*(\d{4})[-/](\d{2})[^A-Za-z0-9]*$/.exec(parts[index] ?? "");
  const trailingDayMatch = /^[^A-Za-z0-9]*(\d{2})(?:[^A-Za-z0-9]*\d+)*[^A-Za-z0-9]*$/.exec(parts[index + 1] ?? "");
  const trailingDay = trailingDayMatch ? Number(trailingDayMatch[1]) : undefined;
  if (yearMonth && trailingDay !== undefined) {
    const date: [number, number, number] = [Number(yearMonth[1]), Number(yearMonth[2]), trailingDay];
    if (isCalendarDate(...date)) return { date, endIndex: index + 2 };
  }
  return undefined;
};

const isCanonicalCalendarDatePath = (parts: string[], index: number, date: CalendarDatePathMatch): boolean => {
  const values = parts.slice(index, date.endIndex);
  if (values.length === 1) return /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(values[0]) || /^\d{8}$/.test(values[0]);
  if (values.length === 2) {
    return /^\d{4}$/.test(values[0]) && /^\d{2}[-/]\d{2}$/.test(values[1])
      || /^\d{4}[-/]\d{2}$/.test(values[0]) && /^\d{2}$/.test(values[1]);
  }
  return values.length === 3 && /^\d{4}$/.test(values[0])
    && /^\d{2}$/.test(values[1]) && /^\d{2}$/.test(values[2]);
};

const matchesOnlyCalendarDate = (value: string, start: number, end: number): boolean => {
  const dates = /(?<![A-Za-z0-9])(?:\d{4}[-/]\d{2}[-/]\d{2}|\d{8})(?![A-Za-z0-9])/g;
  let date: RegExpExecArray | null;
  while ((date = dates.exec(value)) !== null) {
    const parts = date[0].includes("-") || date[0].includes("/")
      ? date[0].split(/[-/]/).map(Number)
      : [Number(date[0].slice(0, 4)), Number(date[0].slice(4, 6)), Number(date[0].slice(6, 8))];
    const trailingSegment = value.slice(date.index + date[0].length).split("/")[0];
    if (parts.length === 3 && isCalendarDate(parts[0], parts[1], parts[2])
      && !hasPhoneContextLabel(value.slice(0, date.index) + date[0])
      && !/^[^A-Za-z0-9]*\d/.test(trailingSegment)
      && start >= date.index && start < date.index + 4 && end <= date.index + date[0].length) return true;
  }
  const versionDates = /(?<![A-Za-z0-9])v(\d{4})[-/](\d{2})[-/](\d{2})(?![A-Za-z0-9])/gi;
  let versionDate: RegExpExecArray | null;
  while ((versionDate = versionDates.exec(value)) !== null) {
    const year = Number(versionDate[1]);
    const month = Number(versionDate[2]);
    const day = Number(versionDate[3]);
    const trailingSegment = value.slice(versionDate.index + versionDate[0].length).split("/")[0];
    if (isCalendarDate(year, month, day) && !/^[^A-Za-z0-9]*\d/.test(trailingSegment)
      && start >= versionDate.index + 1 && start < versionDate.index + 5
      && end <= versionDate.index + versionDate[0].length) return true;
  }
  const dateWithRouteSuffix = /(?<=\/)(\d{4})\/(\d{2})\/(\d{2})\/(\d{1,3})(?=\/(?![^/]*\d)|$)/g;
  let dateSuffix: RegExpExecArray | null;
  while ((dateSuffix = dateWithRouteSuffix.exec(value)) !== null) {
    const year = Number(dateSuffix[1]);
    const month = Number(dateSuffix[2]);
    const day = Number(dateSuffix[3]);
    const precedingSegment = value.slice(0, dateSuffix.index).replace(/\/$/, "").split("/").at(-1) ?? "";
    if (/^\d+$/.test(precedingSegment) || hasPhoneContextLabel(precedingSegment)) continue;
    const routeDigits = dateSuffix[0].replace(/\D/g, "").length;
    if (routeDigits < 9 && isCalendarDate(year, month, day) && start >= dateSuffix.index && start < dateSuffix.index + 4
      && end <= dateSuffix.index + dateSuffix[0].length) return true;
  }
  return false;
};

const findRawPhoneNumberRanges = (value: string): Array<[number, number]> => {
  const phonePattern = /(?<!\d)\d(?:[^A-Za-z0-9]*\d){8,}(?!\d)/g;
  const ranges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;
  while ((match = phonePattern.exec(value)) !== null) {
    ranges.push([match.index, match.index + match[0].length]);
    phonePattern.lastIndex = match.index + 1;
  }
  return ranges;
};

const findPhoneNumberRanges = (value: string): Array<[number, number]> => {
  const withoutDates = value.replace(/(?<![A-Za-z0-9])(?:\d{4}[-/]\d{2}[-/]\d{2}|\d{8})(?![A-Za-z0-9])/g, (candidate) => {
    const parts = candidate.includes("-") || candidate.includes("/") ? candidate.split(/[-/]/).map(Number) : [
      Number(candidate.slice(0, 4)), Number(candidate.slice(4, 6)), Number(candidate.slice(6, 8)),
    ];
    return parts.length === 3 && isCalendarDate(parts[0], parts[1], parts[2]) ? " ".repeat(candidate.length) : candidate;
  });
  return findRawPhoneNumberRanges(withoutDates);
};

const containsPhoneNumber = (value: string): boolean => findPhoneNumberRanges(value).length > 0;

const findInternationalPhoneRanges = (value: string): Array<[number, number]> => {
  const separators = String.raw`[^A-Za-z0-9]*`;
  const internationalPhonePattern = new RegExp(String.raw`(?:\+${separators}\d|(?<!\d)00${separators}[1-9])(?:${separators}\d){7,14}(?!\d)`, "g");
  const ranges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;
  while ((match = internationalPhonePattern.exec(value)) !== null) {
    const digits = match[0].replace(/\D/g, "");
    const isDateOnly = digits.length === 8 && isCalendarDate(
      Number(digits.slice(0, 4)), Number(digits.slice(4, 6)), Number(digits.slice(6, 8)),
    );
    const trailingDate = /[-/](\d{4})[-/](\d{2})[-/](\d{2})(?:\/(\d{1,3}))?$/.exec(match[0]);
    const prefixBeforeDate = trailingDate ? match[0].slice(0, trailingDate.index) : "";
    const modelPrefix = `${value.slice(0, match.index)}${prefixBeforeDate}`;
    const dateIsOnlyAnAttribute = trailingDate && isDatedProductPrefix(modelPrefix) && isCalendarDate(
      Number(trailingDate[1]), Number(trailingDate[2]), Number(trailingDate[3]),
    ) && !trailingDate[4] && !/\d/.test(value.slice(match.index + match[0].length));
    if (!isDateOnly && !dateIsOnlyAnAttribute) {
      const dateSuffixIsRoute = trailingDate && isCalendarDate(
        Number(trailingDate[1]), Number(trailingDate[2]), Number(trailingDate[3]),
      ) && match[0].slice(0, trailingDate.index).replace(/\D/g, "").length >= 8;
      const end = dateSuffixIsRoute ? match.index + trailingDate.index : match.index + match[0].length;
      ranges.push([match.index, end]);
    }
    internationalPhonePattern.lastIndex = match.index + 1;
  }
  return ranges;
};

const unprefixedInternationalCountryCodeMinimumLengths = new Map([
  ["1", 11],
  ["27", 11], ["30", 11], ["31", 11], ["32", 11], ["33", 11], ["34", 11], ["36", 11], ["39", 11], ["44", 12],
  ["49", 11], ["81", 11], ["82", 11], ["84", 11], ["86", 11], ["90", 11], ["91", 11], ["92", 11], ["93", 11], ["94", 11], ["95", 11], ["98", 11],
]);

const isModelDateAttribute = (prefix: string): boolean => {
  const match = /([A-Za-z0-9]+)(?:\+|-)(\d{1,3})(?:v)?$/i.exec(prefix);
  const label = prefix.slice(0, prefix.lastIndexOf("+")).toLowerCase();
  return Boolean(match && ["12", "24", "48"].includes(match[2])
    && /(?:^|[._/-])(?:(?:ivem|ivcm|ivgm|ivam)\d*(?:~\d+[a-z]*)?(?:p\d+g\d+)?(?:-[a-z0-9]+)?|solar[-_]kit|off[-_]grid[-_]inverter|wall|battery)(?:[._/-]|$)/i.test(label)
    && !hasUnsafeModelDateContext(label));
};

const isFelicityModelPrefix = (prefix: string): boolean => {
  const model = prefix.replace(/^(?:felicity(?:-solar)?-)/i, "");
  const validModels = [
    /^ivem-?(?:(?:30|40|50|60|80|100|120)(?:24|48)|(?:3|5)kw|3~5kw|3~5048|8[-~]12048)(?:-(?:ii|saii|salv|lv))?(?:-felicity-solar)?$/i,
    /^ivcm(?:1012|2012|2024|3024|3224)(?:[~-](?:1012|2012|2024|3024|3224))?(?:p1g2)?(?:-(?:pro|lv))?(?:-felicity-solar)?$/i,
    /^ivgm(?:5|6|7|8|10|12|15|20|25)(?:k\d?w?)?(?:(?:lp[123]g1|hp3g3))?$/i,
    /^ivam(?:6048|8048|12048)p1g1$/i,
    /^ivdm4224p1g3$/i,
  ];
  return validModels.some((pattern) => pattern.test(model));
};

const isFelicitySkuPrefix = (prefix: string): boolean => {
  const normalized = prefix.replace(/^(?:felicity(?:-solar)?-)/i, "");
  if (/^(?:ivem|ivcm|ivgm|ivam|ivdm)/i.test(normalized)) return isFelicityModelPrefix(normalized);
  if (/^lpbf/i.test(normalized)) return /^lpbf(?:12300|24100|24200|24300|48100|48150|48200|48250|48300|48350)(?:-(?:a|h|m|p|ii))?$/i.test(normalized);
  if (/^lpba/i.test(normalized)) return /^lpba(?:12100|12200|24100|24200|24300|48100|48200|48206|48250|48300|48350)(?:tg1|wg1|ol)?$/i.test(normalized);
  if (/^pvcb/i.test(normalized)) return /^pvcb(?:0601|0801)$/i.test(normalized);
  return false;
};

const isVerifiedFelicityProductPrefix = (prefix: string): boolean =>
  (isFelicityModelPrefix(prefix) || isFelicitySkuPrefix(prefix))
  && !hasUnsafeModelDateContext(prefix);

const isDatedProductPrefix = (prefix: string): boolean => !hasUnsafeModelDateContext(prefix) && (
  isVerifiedFelicityProductPrefix(prefix) || isModelDateAttribute(prefix)
  || /(?:^|[._/-])battery-\d{1,3}(?:\.\d)?v-\d{1,3}ah$/i.test(prefix)
  || /(?:^|[._/-])solar-battery-kit-\d+(?:[.-]\d+)?kw$/i.test(prefix)
  || /(?:^|[._/-])(?:solar[-_]battery[-_]kit|solar[-_]kit|home[-_]backup[-_]kit|off[-_]grid[-_]inverter)-?\d+(?:[.-]\d+)?kw$/i.test(prefix)
  || /(?:^|[._/-])\d+(?:[.-]\d+)?kw[-_](?:solar[-_]battery[-_]kit|solar[-_]kit|home[-_]backup[-_]kit|off[-_]grid[-_]inverter)$/i.test(prefix)
  || /(?:^|[._/-])solar[-_](?:12|24|48)(?:v)?$/i.test(prefix)
);

const hasUnsafeModelDateContext = (value: string): boolean =>
  hasPhoneContextLabel(value)
  || /(?:^|[\/._-])(?:promo|quote|call|callback|callus|tel(?:ephone)?|phone|whatsapp|contact|wa)(?::|!|[\/._-]|$)/i.test(value);

const phoneContextLabels = new Set([
  "call", "call-me", "call.me", "callback", "callus", "call_number", "call number", "phone", "phone-number", "phone_number", "phone number",
  "tel", "telephone", "telephone-number", "telephone_number", "telephone number", "mobile", "mobile-number", "mobile_number", "mobile number", "sms", "whatsapp", "whatsapp-number", "whatsapp_number", "whatsapp number",
  "contact", "contact-number", "contact_number", "contact number", "contact-us", "wa", "wa.me",
]);

const hasPhoneContextLabel = (value: string): boolean => Array.from(phoneContextLabels).some((label) => {
  const escapedLabel = label.split(/[-_ .]+/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^a-z0-9]+");
  const camelSeparated = value.replace(/([a-z])([A-Z])/g, "$1 $2");
  return new RegExp(`(?:^|[^a-z0-9])${escapedLabel}(?=$|/|[^a-z0-9]*\\d)`, "i").test(camelSeparated);
});

const isModelDateSegment = (value: string): boolean => {
  const date = /[-/](\d{4})[-/](\d{2})[-/](\d{2})$/.exec(value);
  if (!date || !isCalendarDate(Number(date[1]), Number(date[2]), Number(date[3])) || /@/.test(value)) return false;
  const prefix = value.slice(0, date.index).replace(/[._/-]+$/, "");
  const verifiedSku = isVerifiedFelicityProductPrefix(prefix);
  const safeModelDate = isModelDateAttribute(prefix) && !containsPhoneNumber(maskCalendarDates(value))
    && !containsKenyanPhoneNumber(maskCalendarDates(value))
    && !containsInternationalPhoneNumber(maskCalendarDates(value));
  return verifiedSku || safeModelDate;
};

const hasExtraNumericModelRoute = (segments: string[], index: number): boolean => {
  const next = segments[index + 1] ?? "";
  return /^\d{1,3}$/.test(next) || segments.slice(index + 1).some((segment) => /\d/.test(segment));
};

const beginsWithInternationalCountryCode = (value: string): boolean => {
  const separators = String.raw`[^A-Za-z0-9]*`;
  const digits = value.replace(/\D/g, "").length;
  return digits <= 15 && Array.from(unprefixedInternationalCountryCodeMinimumLengths).some(([code, minimumLength]) =>
    digits >= minimumLength
      && (code !== "1" || /^1[2-9]\d{2}[2-9]/.test(value.replace(/\D/g, "")))
      && new RegExp(String.raw`^${code.split("").join(separators)}${separators}\d`).test(value));
};

const findShortSaintHelenaPhoneRanges = (value: string): Array<[number, number]> => {
  const separators = String.raw`[^A-Za-z0-9]*`;
  const pattern = new RegExp(String.raw`(?<!\d)(?:\+${separators}|00${separators})?2${separators}9${separators}0${separators}8(?:${separators}\d){3}(?!\d)`, "g");
  const ranges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value)) !== null) ranges.push([match.index, match.index + match[0].length]);
  return ranges;
};

const containsShortSaintHelenaPhoneNumber = (value: string): boolean => findShortSaintHelenaPhoneRanges(value).length > 0;

const containsInternationalPhoneNumber = (value: string): boolean =>
  containsShortSaintHelenaPhoneNumber(value) || findInternationalPhoneRanges(value).length > 0
  || findRawPhoneNumberRanges(value).some(([start, end]) => beginsWithInternationalCountryCode(value.slice(start, end)));

const containsPhoneAcrossCalendarDate = (value: string): boolean => {
  const datePattern = /(?<![A-Za-z0-9])(?:\d{4}[-/]\d{2}[-/]\d{2}|\d{8})(?![A-Za-z0-9])/g;
  let match: RegExpExecArray | null;
  let hasValidDate = false;
  while ((match = datePattern.exec(value)) !== null) {
    const dateStart = match.index;
    const candidate = match[0];
    const parts = candidate.includes("-") || candidate.includes("/")
      ? candidate.split(/[-/]/).map(Number)
      : [Number(candidate.slice(0, 4)), Number(candidate.slice(4, 6)), Number(candidate.slice(6, 8))];
    if (parts.length !== 3 || !isCalendarDate(parts[0], parts[1], parts[2])) continue;
    hasValidDate = true;
    const localValue = value.replace(new RegExp(datePattern.source, "g"), (otherDate, offset: number) =>
      offset === dateStart ? otherDate : " ".repeat(otherDate.length));
    if (containsKenyanPhoneNumber(localValue) || containsInternationalPhoneNumber(localValue)) return true;
  }
  if (!hasValidDate) return false;
  const phoneWindowPattern = /(?<!\d)\d(?:[^A-Za-z0-9]*\d){7,14}(?!\d)/g;
  while ((match = phoneWindowPattern.exec(value)) !== null) {
    const candidate = match[0];
    if (containsKenyanPhoneNumber(candidate) || containsInternationalPhoneNumber(candidate)) return true;
    phoneWindowPattern.lastIndex = match.index + 1;
  }
  return false;
};

const beginsWithKenyanInternationalPrefix = (value: string): boolean => {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("254") || digits.startsWith("00254");
};

const kenyanPhoneSeparator = String.raw`[\s()+./,_:;|*~\\\-\u00a0\u2000-\u200a\u202f\u2010-\u2015]*`;
const mobileLineNumber = String.raw`(?:1${kenyanPhoneSeparator}0${kenyanPhoneSeparator}[0-8](?:${kenyanPhoneSeparator}\d){6}|1${kenyanPhoneSeparator}1${kenyanPhoneSeparator}\d(?:${kenyanPhoneSeparator}\d){6}|1${kenyanPhoneSeparator}2${kenyanPhoneSeparator}[0468](?:${kenyanPhoneSeparator}\d){6}|1${kenyanPhoneSeparator}3${kenyanPhoneSeparator}0(?:${kenyanPhoneSeparator}\d){6}|1${kenyanPhoneSeparator}4${kenyanPhoneSeparator}[0-6](?:${kenyanPhoneSeparator}\d){6}|7(?:${kenyanPhoneSeparator}\d){8})`;
const fixedAreaNumber = String.raw`(?:2${kenyanPhoneSeparator}0(?:${kenyanPhoneSeparator}\d){6,7}|4${kenyanPhoneSeparator}0(?:${kenyanPhoneSeparator}\d){6,7}|4${kenyanPhoneSeparator}1(?:${kenyanPhoneSeparator}\d){7}|4${kenyanPhoneSeparator}2(?:${kenyanPhoneSeparator}\d){5,7}|4${kenyanPhoneSeparator}3(?:${kenyanPhoneSeparator}\d){7}|4${kenyanPhoneSeparator}[45](?:${kenyanPhoneSeparator}\d){5,7}|4${kenyanPhoneSeparator}6(?:${kenyanPhoneSeparator}\d){7}|5${kenyanPhoneSeparator}0(?:${kenyanPhoneSeparator}\d){7}|5${kenyanPhoneSeparator}1(?:${kenyanPhoneSeparator}\d){6,7}|5${kenyanPhoneSeparator}[2-7](?:${kenyanPhoneSeparator}\d){5,7}|5${kenyanPhoneSeparator}8(?:${kenyanPhoneSeparator}\d){7}|5${kenyanPhoneSeparator}9(?:${kenyanPhoneSeparator}\d){5,7}|6${kenyanPhoneSeparator}[01](?:${kenyanPhoneSeparator}\d){5,7}|6${kenyanPhoneSeparator}2(?:${kenyanPhoneSeparator}\d){7}|6${kenyanPhoneSeparator}4(?:${kenyanPhoneSeparator}\d){5,7}|6${kenyanPhoneSeparator}5(?:${kenyanPhoneSeparator}\d){7}|6${kenyanPhoneSeparator}6(?:${kenyanPhoneSeparator}\d){6,7}|6${kenyanPhoneSeparator}7(?:${kenyanPhoneSeparator}\d){5,7}|6${kenyanPhoneSeparator}8(?:${kenyanPhoneSeparator}\d){7}|6${kenyanPhoneSeparator}9(?:${kenyanPhoneSeparator}\d){5,7})`;
const kenyanPhonePattern = new RegExp(String.raw`(?<!\d)(?:2${kenyanPhoneSeparator}5${kenyanPhoneSeparator}4${kenyanPhoneSeparator}${mobileLineNumber}|00${kenyanPhoneSeparator}254${kenyanPhoneSeparator}${mobileLineNumber}|000${kenyanPhoneSeparator}254${kenyanPhoneSeparator}${mobileLineNumber}|254${kenyanPhoneSeparator}${mobileLineNumber}|${mobileLineNumber}|00${kenyanPhoneSeparator}254${kenyanPhoneSeparator}${fixedAreaNumber}|000${kenyanPhoneSeparator}254${kenyanPhoneSeparator}${fixedAreaNumber}|254${kenyanPhoneSeparator}${fixedAreaNumber}|0${kenyanPhoneSeparator}${fixedAreaNumber}|${fixedAreaNumber}|0${kenyanPhoneSeparator}${mobileLineNumber})`, "g");

const containsKenyanPhoneNumber = (value: string): boolean => {
  kenyanPhonePattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = kenyanPhonePattern.exec(value)) !== null) {
    if (!matchesOnlyCalendarDate(value, match.index, match.index + match[0].length)) {
      kenyanPhonePattern.lastIndex = 0;
      return true;
    }
    kenyanPhonePattern.lastIndex = match.index + 1;
  }
  return false;
};

const overlapsKenyanPhoneNumber = (value: string, start: number, end: number): boolean => {
  kenyanPhonePattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = kenyanPhonePattern.exec(value)) !== null) {
    const matchEnd = match.index + match[0].length;
    kenyanPhonePattern.lastIndex = match.index + 1;
    if (matchesOnlyCalendarDate(value, match.index, matchEnd)) continue;
    if (match.index < end && matchEnd > start) return true;
  }
  return false;
};

const hasKenyanPhoneStartingInRange = (value: string, start: number, end: number): boolean => {
  kenyanPhonePattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = kenyanPhonePattern.exec(value)) !== null) {
    const matchEnd = match.index + match[0].length;
    kenyanPhonePattern.lastIndex = match.index + 1;
    if (match.index >= start && match.index < end && !matchesOnlyCalendarDate(value, match.index, matchEnd)) return true;
  }
  return false;
};

const maskCalendarDates = (value: string): string =>
  value.replace(/(?<![A-Za-z0-9])(?:\d{4}[-/]\d{2}[-/]\d{2}|\d{8})(?![A-Za-z0-9])/g, (candidate, offset: number) => {
    const parts = candidate.includes("-") || candidate.includes("/")
      ? candidate.split(/[-/]/).map(Number)
      : [Number(candidate.slice(0, 4)), Number(candidate.slice(4, 6)), Number(candidate.slice(6, 8))];
    if (parts.length !== 3 || !isCalendarDate(parts[0], parts[1], parts[2])) return candidate;
    const dateBelongsToPhone = overlapsKenyanPhoneNumber(value, offset, offset + candidate.length);
    return dateBelongsToPhone ? candidate : "x".repeat(candidate.length);
  });

const decodePathSegment = (value: string): string => {
  const decodePercentRuns = (input: string): string => input.replace(/(?:%[\da-f]{2})+/gi, encoded => {
    const bytes = encoded.match(/[\da-f]{2}/gi)?.map(byte => Number.parseInt(byte, 16)) ?? [];
    return new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }).decode(new Uint8Array(bytes));
  });
  let decoded = value;
  for (let attempt = 0; attempt < 8; attempt += 1) decoded = decodePercentRuns(decoded);
  return normalizeDecimalDigits(decoded.normalize("NFKC"))
    .replace(/[\u2010-\u2015\u2212\ufe63\uff0d]/g, "-")
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, "");
};

const hasRemainingPercentEncoding = (value: string): boolean => /%[\da-f]{2}/i.test(value);

const isPhoneLikePriceFilter = (value: string): boolean => {
  const [integer, decimal] = value.split(".");
  if (containsPhoneNumber(integer) || containsKenyanPhoneNumber(integer)) return true;
  const combined = `${integer}${decimal ?? ""}`;
  const shortInternationalNumber = /^(?:247(?:[45]\d{4}|6[23467]\d{3})|290[256]\d{4})$/.test(combined)
    || containsShortSaintHelenaPhoneNumber(combined);
  if (decimal !== undefined && shortInternationalNumber) return true;
  if (decimal !== undefined && combined.length >= 10 && combined.length <= 15
    && (containsPhoneNumber(combined) || containsKenyanPhoneNumber(combined))) return true;
  if (decimal !== undefined && /^0\d{9}$/.test(`${integer}${decimal}`)) return true;
  return decimal !== undefined
    && integer.length + decimal.length >= 7
    && containsKenyanPhoneNumber(`${integer}${decimal}`);
};

const cleanCampaignValue = (value: string | null): string | undefined => {
  if (!value || value.length > 100) return undefined;
  const decoded = decodePathSegment(value);
  if (hasRemainingPercentEncoding(decoded) || /@|https?:/i.test(decoded)) return undefined;
  const cleaned = decoded.trim().replace(/[^\w .~-]/g, "").replace(/\s+/g, " ");
  const privacyCheckedValue = maskCalendarDates(decoded);
  const possiblePlus = privacyCheckedValue.replace(/(^|[^A-Za-z0-9])\s*(?=\d(?:[^A-Za-z0-9]*\d){7,14}(?!\d))/g, "$1+");
  const containsPrivateNumber = (candidate: string): boolean =>
    containsPhoneNumber(candidate) || containsKenyanPhoneNumber(candidate) || containsInternationalPhoneNumber(candidate);
  const datedProduct = /^(.*?)[._/-](\d{4})-(\d{2})-(\d{2})$/.exec(decoded);
  const datedProductPrefix = datedProduct?.[1] ?? "";
  const datedProductPossiblePlus = datedProductPrefix.replace(/(^|[^A-Za-z0-9])\s*(?=\d(?:[^A-Za-z0-9]*\d){7,14}(?!\d))/g, "$1+");
  const verifiedFelicitySku = isVerifiedFelicityProductPrefix(datedProductPrefix);
  if (datedProduct && isCalendarDate(Number(datedProduct[2]), Number(datedProduct[3]), Number(datedProduct[4]))
    && isDatedProductPrefix(datedProductPrefix)
    && cleaned && (verifiedFelicitySku
      || !containsPrivateNumber(datedProductPrefix) && !containsPrivateNumber(datedProductPossiblePlus))
    && (verifiedFelicitySku || !containsKenyanPhoneNumber(decoded) && !containsInternationalPhoneNumber(decoded)
      && !containsPhoneAcrossCalendarDate(decoded))) {
    return cleaned;
  }
  return cleaned && !containsPrivateNumber(decoded) && !containsPrivateNumber(possiblePlus)
    && !containsPhoneAcrossCalendarDate(decoded)
    && !containsPrivateNumber(cleaned) ? cleaned : undefined;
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

export const sanitizePageUrl = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (url.pathname.length > 128) return `${url.origin}/:redacted`;
    const pathSegments = url.pathname.split("/");
    const orderIdPresent = /^\/orders\/[^/]+(?=\/|$)/i.test(url.pathname);
    const decodedSegments = pathSegments.map(decodePathSegment);
    if (decodedSegments.some(hasRemainingPercentEncoding)) return `${url.origin}/:redacted`;
    const pathnameForPrivacyCheck = decodedSegments.join("/");
    const decodedArchiveRoute = /^\/archive\/\d{4}\/\d{2}\/\d{2}\/\d{1,3}(?:\/|$)/i.test(pathnameForPrivacyCheck);
    const rawCanonicalArchiveRoute = /^\/archive\/\d{4}\/\d{2}\/\d{2}\/\d{1,3}(?:\/|$)/i.test(url.pathname);
    const safeSegments = decodedSegments.map((segment, index) => {
      const precedingContext = decodedSegments.slice(0, index).join("/");
      const modelDate = isModelDateSegment(segment);
      const safeModelDate = modelDate && !hasUnsafeModelDateContext(precedingContext)
        && !hasExtraNumericModelRoute(decodedSegments, index);
      const privateSegment = (modelDate && !safeModelDate) || (!safeModelDate && (hasRemainingPercentEncoding(segment) || /@/.test(segment)
        || containsPhoneNumber(maskCalendarDates(segment)) || containsKenyanPhoneNumber(maskCalendarDates(segment))));
      return privateSegment ? ":redacted" : pathSegments[index];
    });
    const phonePattern = kenyanPhonePattern;
    phonePattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = phonePattern.exec(pathnameForPrivacyCheck)) !== null) {
      phonePattern.lastIndex = match.index + 1;
      if (matchesOnlyCalendarDate(pathnameForPrivacyCheck, match.index, match.index + match[0].length)) continue;
      if (!match[0].includes("/")) continue;
      const matchStart = match.index;
      const matchEnd = matchStart + match[0].length;
      let segmentStart = 0;
      decodedSegments.forEach((segment, index) => {
        const segmentEnd = segmentStart + segment.length;
        if (matchStart < segmentEnd && matchEnd > segmentStart) safeSegments[index] = ":redacted";
        segmentStart = segmentEnd + 1;
      });
    }
    for (const [matchStart, matchEnd] of findInternationalPhoneRanges(pathnameForPrivacyCheck)) {
      const candidate = pathnameForPrivacyCheck.slice(matchStart, matchEnd);
      if (beginsWithKenyanInternationalPrefix(candidate)
        && overlapsKenyanPhoneNumber(pathnameForPrivacyCheck, matchStart, matchEnd)) continue;
      let segmentStart = 0;
      decodedSegments.forEach((segment, index) => {
        const segmentEnd = segmentStart + segment.length;
        if (matchStart < segmentEnd && matchEnd > segmentStart) safeSegments[index] = ":redacted";
        segmentStart = segmentEnd + 1;
      });
    }
    for (const [matchStart, matchEnd] of findShortSaintHelenaPhoneRanges(pathnameForPrivacyCheck)) {
      let segmentStart = 0;
      decodedSegments.forEach((segment, index) => {
        const segmentEnd = segmentStart + segment.length;
        if (matchStart < segmentEnd && matchEnd > segmentStart) safeSegments[index] = ":redacted";
        segmentStart = segmentEnd + 1;
      });
    }
    for (const [matchStart, matchEnd] of findRawPhoneNumberRanges(pathnameForPrivacyCheck)) {
      const candidate = pathnameForPrivacyCheck.slice(matchStart, matchEnd);
      if (!beginsWithInternationalCountryCode(candidate)) continue;
      let segmentStart = 0;
      decodedSegments.forEach((segment, index) => {
        const segmentEnd = segmentStart + segment.length;
        if (matchStart < segmentEnd && matchEnd > segmentStart) safeSegments[index] = ":redacted";
        segmentStart = segmentEnd + 1;
      });
    }
    for (const [matchStart, matchEnd] of findPhoneNumberRanges(pathnameForPrivacyCheck)) {
      const candidate = pathnameForPrivacyCheck.slice(matchStart, matchEnd);
      const hasOverlappingKenyanMatch = overlapsKenyanPhoneNumber(pathnameForPrivacyCheck, matchStart, matchEnd);
      if (hasOverlappingKenyanMatch && !beginsWithInternationalCountryCode(candidate)) continue;
      let segmentStart = 0;
      let matchedDateSegment = -1;
      decodedSegments.forEach((segment, index) => {
        const segmentEnd = segmentStart + segment.length;
        if (matchStart < segmentEnd && matchEnd > segmentStart) {
          safeSegments[index] = ":redacted";
          if (/^\d{8}$/.test(segment) && isCalendarDate(
            Number(segment.slice(0, 4)), Number(segment.slice(4, 6)), Number(segment.slice(6, 8)),
          )) matchedDateSegment = index;
        }
        segmentStart = segmentEnd + 1;
      });
      if (matchedDateSegment >= 0) {
        for (let index = matchedDateSegment + 1; index < decodedSegments.length && /\d/.test(decodedSegments[index]); index += 1) {
          safeSegments[index] = ":redacted";
        }
      }
    }
    decodedSegments.forEach((segment, index) => {
      const normalized = maskCalendarDates(segment);
      if (!containsKenyanPhoneNumber(normalized) && !containsInternationalPhoneNumber(normalized)) return;
      let last = index + 1;
      while (last < decodedSegments.length && (!decodedSegments[last] || /\d/.test(decodedSegments[last])
        || /^[^A-Za-z0-9]*$/.test(decodedSegments[last]))) last += 1;
      const trailingDigits = decodedSegments.slice(index + 1, last).join("").replace(/\D/g, "").length;
      if (trailingDigits < 7) return;
      for (let tail = index + 1; tail < last; tail += 1) safeSegments[tail] = ":redacted";
    });
    const decodedPathParts = decodedSegments.flatMap((segment, segmentIndex) =>
      segment.split("/").map((part) => ({ part, segmentIndex })));
    const phoneContextDateSegments = new Set<number>();
    decodedPathParts.forEach((_, index) => {
      const parts = decodedPathParts.map(({ part }) => part);
      const date = calendarDatePathAt(parts, index);
      if (!date) return;
      const dateDigits = parts.slice(index, date.endIndex).join("").replace(/\D/g, "").length;
      let suffixEndIndex = date.endIndex;
      let suffixDigits = 0;
      while (suffixEndIndex < parts.length) {
        if (calendarDatePathAt(parts, suffixEndIndex)) break;
        const suffixPart = parts[suffixEndIndex] ?? "";
        const digitCount = suffixPart.replace(/\D/g, "").length;
        const startsWithNumericData = /^[^\p{L}]*\d/u.test(suffixPart);
        if (digitCount > 0 && (startsWithNumericData || !/[\p{L}\p{N}]/u.test(suffixPart.replace(/\d/g, "")))) {
          suffixDigits += digitCount;
          suffixEndIndex += 1;
          continue;
        }
        if (!/[\p{L}\p{N}]/u.test(suffixPart)) {
          suffixEndIndex += 1;
          continue;
        }
        break;
      }
      let firstNumericPrefix = index;
      let prefixDigits = 0;
      while (firstNumericPrefix > 0) {
        const previousSegmentIndex = decodedPathParts[firstNumericPrefix - 1]?.segmentIndex;
        if (previousSegmentIndex !== undefined && phoneContextDateSegments.has(previousSegmentIndex)) break;
        const previousPart = parts[firstNumericPrefix - 1] ?? "";
        const previousDigits = previousPart.replace(/\D/g, "").length;
        if (previousDigits > 0 && /^[^\p{L}\p{N}]*$/u.test(previousPart.replace(/\d/g, ""))) {
          firstNumericPrefix -= 1;
          prefixDigits += previousDigits;
          continue;
        }
        if (!/[\p{L}\p{N}]/u.test(previousPart)) {
          firstNumericPrefix -= 1;
          continue;
        }
        break;
      }
      const precedingPath = parts.slice(0, index).join("/");
      const previousPart = decodedPathParts[index - 1]?.part ?? "";
      const previousSegmentIndex = decodedPathParts[index - 1]?.segmentIndex ?? 0;
      const previousPartDigits = previousPart.replace(/\D/g, "").length;
      const priorPhoneRedacted = safeSegments[previousSegmentIndex] === ":redacted"
        && (phoneContextDateSegments.has(previousSegmentIndex) || previousPartDigits >= 4);
      const numberLikeDatePrefix = prefixDigits > 0 && prefixDigits + dateDigits >= 9
        && !priorPhoneRedacted && !isDatedProductPrefix(precedingPath);
      const numberLikeDateRoute = dateDigits + suffixDigits >= 9;
      if (!numberLikeDatePrefix && !numberLikeDateRoute) return;
      const lastRedactedPart = suffixDigits > 0 ? suffixEndIndex - 1 : date.endIndex - 1;
      for (let partIndex = firstNumericPrefix; partIndex <= lastRedactedPart; partIndex += 1) {
        const segmentIndex = decodedPathParts[partIndex]?.segmentIndex;
        if (segmentIndex === undefined) continue;
        safeSegments[segmentIndex] = ":redacted";
        phoneContextDateSegments.add(segmentIndex);
      }
    });
    decodedPathParts.forEach(({ part, segmentIndex }, index) => {
      const context = decodedPathParts.slice(0, index + 1).map(({ part: value }) => value).join("/");
      const labelContext = hasPhoneContextLabel(context);
      let prefix = "";
      let dateParts: [number, number, number] | undefined;
      let last = index + 1;
      const separatedDate = /^(.*?)(\d{4})[-/](\d{2})[-/](\d{2})/.exec(part);
      const compact = /^(.*?)(\d{8})/.exec(part);
      const yearMonth = /^(.*?)(\d{4})[-/](\d{2})$/.exec(part);
      const year = /^(.*?)(\d{4})$/.exec(part);
      if (separatedDate) {
        prefix = separatedDate[1];
        dateParts = [Number(separatedDate[2]), Number(separatedDate[3]), Number(separatedDate[4])];
      } else if (compact) {
        prefix = compact[1];
        const digits = compact[2];
        dateParts = [Number(digits.slice(0, 4)), Number(digits.slice(4, 6)), Number(digits.slice(6, 8))];
      } else if (yearMonth) {
        prefix = yearMonth[1];
        const day = /^\D*(\d{2})\D*$/.exec(decodedPathParts[index + 1]?.part ?? "")?.[1];
        if (day) dateParts = [Number(yearMonth[2]), Number(yearMonth[3]), Number(day)];
        last = index + 2;
      } else if (year) {
        prefix = year[1];
        const month = /^\D*(\d{2})\D*$/.exec(decodedPathParts[index + 1]?.part ?? "")?.[1];
        const monthDay = /^\D*(\d{2})[-/](\d{2})\D*$/.exec(decodedPathParts[index + 1]?.part ?? "");
        const day = /^\D*(\d{2})\D*$/.exec(decodedPathParts[index + 2]?.part ?? "")?.[1];
        if (monthDay) dateParts = [Number(year[2]), Number(monthDay[1]), Number(monthDay[2])];
        else if (month && day) dateParts = [Number(year[2]), Number(month), Number(day)];
        last = monthDay ? index + 2 : index + 3;
      }
      if (!dateParts || !isCalendarDate(...dateParts)) return;
      const normalizedProductPrefix = prefix.replace(/[._/-]+$/, "");
      const fullDatedValue = `${prefix}${decodedPathParts.slice(index, last).map(({ part: value }) => value).join("/")}`;
      const verifiedFelicitySku = isVerifiedFelicityProductPrefix(normalizedProductPrefix);
      if (isDatedProductPrefix(normalizedProductPrefix)
        && (verifiedFelicitySku
          || !containsKenyanPhoneNumber(fullDatedValue) && !containsInternationalPhoneNumber(fullDatedValue))) return;
      if (!labelContext && prefix.replace(/\D/g, "").length === 0) return;
      while (last < decodedPathParts.length && (!decodedPathParts[last].part || /\d/.test(decodedPathParts[last].part)
        || /^[^A-Za-z0-9]*$/.test(decodedPathParts[last].part))) last += 1;
      const routeDigits = decodedPathParts.slice(index, last).map(({ part: value }) => value).join("").replace(/\D/g, "").length;
      const prefixDigitCount = prefix.replace(/\D/g, "").length;
      if (!labelContext && prefixDigitCount + routeDigits < 9) return;
      for (let partIndex = index; partIndex < last; partIndex += 1) {
        const pathSegment = decodedPathParts[partIndex].segmentIndex;
        safeSegments[pathSegment] = ":redacted";
        phoneContextDateSegments.add(pathSegment);
      }
      if (labelContext) {
        decodedPathParts.slice(0, index).forEach(({ part: contextPart, segmentIndex: contextSegment }) => {
          if (hasPhoneContextLabel(contextPart) && /\d/.test(contextPart)) {
            safeSegments[contextSegment] = ":redacted";
            phoneContextDateSegments.add(contextSegment);
          }
        });
      }
    });
    decodedPathParts.forEach(({ part: segment, segmentIndex }, index) => {
      const compactDate = /^(\d{8})/.exec(segment)?.[1];
      if (!compactDate || !isCalendarDate(
        Number(compactDate.slice(0, 4)), Number(compactDate.slice(4, 6)), Number(compactDate.slice(6, 8)),
      )) return;
      const prefix = decodedPathParts.slice(0, index).map(({ part }) => part).join("/");
      const phonePrefixRedacted = safeSegments[segmentIndex - 1] === ":redacted";
      if (!phonePrefixRedacted && !findInternationalPhoneRanges(prefix).some(([, end]) => end === prefix.length)) return;
      let last = index + 1;
      while (last < decodedPathParts.length && (!decodedPathParts[last].part || /\d/.test(decodedPathParts[last].part)
        || /^[^A-Za-z0-9]*$/.test(decodedPathParts[last].part))) last += 1;
      for (let part = index; part < last; part += 1) {
        const pathSegment = decodedPathParts[part].segmentIndex;
        safeSegments[pathSegment] = ":redacted";
        phoneContextDateSegments.add(pathSegment);
      }
    });
    decodedPathParts.forEach((_, index) => {
      const date = calendarDatePathAt(decodedPathParts.map(({ part }) => part), index);
      if (!date) return;
      const precedingContext = decodedPathParts.slice(0, index).map(({ part }) => part).join("/");
      if (!hasPhoneContextLabel(precedingContext)) return;
      let last = date.endIndex;
      while (/\d/.test(decodedPathParts[last]?.part ?? "")) last += 1;
      const firstSegment = decodedPathParts[index]?.segmentIndex ?? 0;
      const lastSegment = decodedPathParts[last - 1]?.segmentIndex ?? firstSegment;
      for (let segment = firstSegment; segment <= lastSegment; segment += 1) {
        safeSegments[segment] = ":redacted";
        phoneContextDateSegments.add(segment);
      }
    });
    decodedPathParts.forEach(({ part: year }, index) => {
      const month = decodedPathParts[index + 1]?.part;
      const day = decodedPathParts[index + 2]?.part;
      const suffix = decodedPathParts[index + 3]?.part;
      if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month ?? "") || !/^\d{2}$/.test(day ?? "")
        || !isCalendarDate(Number(year), Number(month), Number(day))) return;
      const preceding = decodedPathParts[index - 1]?.part ?? "";
      const precedingContext = decodedPathParts.slice(0, index).map(({ part }) => part).join("/");
      const hasPhoneContext = hasPhoneContextLabel(precedingContext);
      const hasNumericPrefix = /^\d+$/.test(preceding);
      const hasNumericSuffix = /^\d{1,3}$/.test(suffix ?? "");
      if (!hasPhoneContext && (!hasNumericPrefix || !hasNumericSuffix)) return;
      const prefix = decodedPathParts.slice(0, index).map(({ part }) => part).join("/");
      if (hasNumericPrefix && findInternationalPhoneRanges(prefix).some(([, end]) => end === prefix.length)) return;
      const first = hasPhoneContext ? index : index - 1;
      const last = hasNumericSuffix ? index + 4 : index + 3;
      const digitCount = decodedPathParts.slice(first, last).map(({ part }) => part).join("").replace(/\D/g, "").length;
      if (digitCount < 8) return;
      const firstSegment = decodedPathParts[first]?.segmentIndex ?? 0;
      const lastSegment = decodedPathParts[last - 1]?.segmentIndex ?? firstSegment;
      for (let segment = firstSegment; segment <= lastSegment; segment += 1) {
        safeSegments[segment] = ":redacted";
        phoneContextDateSegments.add(segment);
      }
    });
    decodedSegments.forEach((segment, index) => {
      if (isModelDateSegment(segment)) {
        const precedingContext = decodedSegments.slice(0, index).join("/");
        if (hasPhoneContextLabel(precedingContext) || hasUnsafeModelDateContext(precedingContext)
          || hasExtraNumericModelRoute(decodedSegments, index)) return;
        const lowVoltageModel = /\+(?:12|24)(?:v)?-/i.test(segment);
        if (lowVoltageModel && /^\d{1,3}$/.test(decodedSegments[index + 1] ?? "")) {
          safeSegments[index] = ":redacted";
          return;
        }
        safeSegments[index] = pathSegments[index];
      }
    });
    decodedPathParts.forEach((_, index) => {
      const date = calendarDatePathAt(decodedPathParts.map(({ part }) => part), index);
      if (!date) return;
      if (!isCanonicalCalendarDatePath(decodedPathParts.map(({ part }) => part), index, date)) return;
      const dateParts = decodedPathParts.slice(index, date.endIndex);
      if (dateParts.some(({ part, segmentIndex }) => decodedSegments[segmentIndex] !== part)) return;
      const prefix = decodedPathParts.slice(0, index).map(({ part }) => part).join("/");
      if (!findInternationalPhoneRanges(prefix).some(([, end]) => end === prefix.length)) return;
      const dateStart = prefix.length + 1;
      const dateEnd = dateStart + dateParts.map(({ part }) => part).join("/").length;
      const firstDatePart = dateParts[0]?.part ?? "";
      const phoneStart = /^\d{8}$/.test(firstDatePart) ? dateStart : dateStart + 5;
      if (hasKenyanPhoneStartingInRange(pathnameForPrivacyCheck, phoneStart, dateEnd)) return;
      const routeSuffix = decodedPathParts[date.endIndex];
      if (routeSuffix && !/^\d{1,3}$/.test(routeSuffix.part)) return;
      if (routeSuffix && dateParts.map(({ part }) => part).join("").replace(/\D/g, "").length
        + routeSuffix.part.replace(/\D/g, "").length >= 9) return;
      const trailingNumericData = decodedPathParts.slice(date.endIndex + (routeSuffix ? 1 : 0))
        .some(({ part }) => /\d/.test(part));
      if (trailingNumericData) return;
      const tail = decodedPathParts.slice(date.endIndex + (routeSuffix ? 1 : 0)).map(({ part }) => part).join("/");
      if (containsPhoneNumber(tail) || containsKenyanPhoneNumber(tail) || containsInternationalPhoneNumber(tail)) return;
      const suffixIsSafeRoute = /^\d{1,3}$/.test(routeSuffix?.part ?? "")
        && dateParts.map(({ part }) => part).join("").replace(/\D/g, "").length
          + (routeSuffix?.part.replace(/\D/g, "").length ?? 0) < 9
        && !containsPhoneNumber(decodedPathParts.slice(date.endIndex).map(({ part }) => part).join("/"))
        && !containsKenyanPhoneNumber(decodedPathParts.slice(date.endIndex).map(({ part }) => part).join("/"));
      const partsToRestore = suffixIsSafeRoute && routeSuffix ? [...dateParts, routeSuffix] : dateParts;
      if (partsToRestore.some(({ part, segmentIndex }) => decodedSegments[segmentIndex] !== part)) return;
      for (const part of partsToRestore) {
        if (phoneContextDateSegments.has(part.segmentIndex)) return;
        safeSegments[part.segmentIndex] = pathSegments[part.segmentIndex];
      }
    });
    decodedPathParts.forEach((_, index) => {
      const date = calendarDatePathAt(decodedPathParts.map(({ part }) => part), index);
      if (!date) return;
      if (!isCanonicalCalendarDatePath(decodedPathParts.map(({ part }) => part), index, date)) return;
      const dateParts = decodedPathParts.slice(index, date.endIndex);
      if (dateParts.some(({ part, segmentIndex }) => decodedSegments[segmentIndex] !== part
        || phoneContextDateSegments.has(segmentIndex))) return;
      const prefix = decodedPathParts.slice(0, index).map(({ part: value }) => value).join("/");
      if (!findInternationalPhoneRanges(prefix).some(([, end]) => end === prefix.length)) return;
      const dateStart = prefix.length + 1;
      const dateEnd = dateStart + dateParts.map(({ part }) => part).join("/").length;
      const firstDatePart = dateParts[0]?.part ?? "";
      const phoneStart = /^\d{8}$/.test(firstDatePart) ? dateStart : dateStart + 5;
      if (hasKenyanPhoneStartingInRange(pathnameForPrivacyCheck, phoneStart, dateEnd)) return;
      const following = decodedPathParts.slice(index).map(({ part: value }) => value).join("/");
      const routeSuffix = decodedPathParts[date.endIndex];
      if (routeSuffix && !/^\d{1,3}$/.test(routeSuffix.part)) return;
      if (routeSuffix && dateParts.map(({ part }) => part).join("").replace(/\D/g, "").length
        + routeSuffix.part.replace(/\D/g, "").length >= 9) return;
      const trailingNumericData = decodedPathParts.slice(date.endIndex + (routeSuffix ? 1 : 0))
        .some(({ part }) => /\d/.test(part));
      if (trailingNumericData) return;
      const tail = decodedPathParts.slice(date.endIndex + (routeSuffix ? 1 : 0))
        .map(({ part: value }) => value).join("/");
      if (containsPhoneNumber(following) || containsKenyanPhoneNumber(following)
        || containsInternationalPhoneNumber(tail)) return;
      for (const datePart of dateParts) safeSegments[datePart.segmentIndex] = pathSegments[datePart.segmentIndex];
      if (routeSuffix && /^\d{1,3}$/.test(routeSuffix.part)
        && dateParts.map(({ part }) => part).join("").replace(/\D/g, "").length
          + routeSuffix.part.replace(/\D/g, "").length < 9
        && !phoneContextDateSegments.has(routeSuffix.segmentIndex)
        && decodedSegments[routeSuffix.segmentIndex] === routeSuffix.part) {
        safeSegments[routeSuffix.segmentIndex] = pathSegments[routeSuffix.segmentIndex];
      }
    });
    if (decodedArchiveRoute && !rawCanonicalArchiveRoute) {
      for (let index = 2; index < safeSegments.length; index += 1) safeSegments[index] = ":redacted";
    }
    if (orderIdPresent && safeSegments[2] !== ":redacted") safeSegments[2] = ":id";
    const pathname = safeSegments.reduce<string[]>((segments, segment) => {
      if (segment !== ":redacted" || segments[segments.length - 1] !== ":redacted") segments.push(segment);
      return segments;
    }, []).join("/");
    const campaigns = campaignParamsFromSearch(url.search);
    const query = new URLSearchParams();
    if (campaigns.campaign_source) query.set("utm_source", campaigns.campaign_source);
    if (campaigns.campaign_medium) query.set("utm_medium", campaigns.campaign_medium);
    if (campaigns.campaign_name) query.set("utm_campaign", campaigns.campaign_name);
    for (const key of ["gclid", "gbraid", "wbraid", "srsltid"] as const) {
      const clickId = url.searchParams.get(key);
      if (clickId && clickId.length <= 200 && /^[\w-]+$/.test(clickId)
        && !containsPhoneNumber(clickId) && !containsKenyanPhoneNumber(clickId)
        && !containsInternationalPhoneNumber(clickId) && !containsPhoneAcrossCalendarDate(clickId)) query.set(key, clickId);
    }
    if (url.pathname === "/" || url.pathname === "/shop" || url.pathname.startsWith("/shop/")) {
      const search = url.searchParams;
      if (search.get("name")?.trim()) query.set("search", "1");
      const type = search.get("type")?.toLowerCase();
      if (type && ["off-grid", "hybrid", "battery", "kit", "solar-panels", "physical", "digital"].includes(type)) query.set("type", type);
      const phase = search.get("phase")?.toLowerCase();
      if (phase && ["single", "three", "single-phase", "three-phase", "1", "3"].includes(phase)) query.set("phase", phase);
      const voltage = search.get("voltage");
      if (voltage && ["12", "24", "48"].includes(voltage)) query.set("voltage", voltage);
      const power = search.get("power")?.replace(/[ ,]/g, "");
      if (power && /^\d{1,3}(?:\.\d{1,2})?$/.test(power)) query.set("power", power);
      const sort = search.get("sort")?.toLowerCase();
      if (sort && ["asc price", "desc price", "asc name", "desc name", "asc lastupdated", "desc lastupdated", "asc created", "desc created"].includes(sort)) {
        query.set("sort", sort);
      }
      for (const key of ["min", "max"] as const) {
        const rawAmount = search.get(key);
        const amount = rawAmount?.replace(/[ ,]/g, "");
        if (amount && /^\d{1,12}(?:\.\d{1,2})?$/.test(amount) && !isPhoneLikePriceFilter(amount)) query.set(key, amount);
      }
      const page = search.get("page");
      if (page && /^\d{1,5}$/.test(page) && Number(page) > 0) query.set("page", String(Number(page)));
    }
    const queryString = query.toString();
    return `${url.origin}${pathname}${queryString ? `?${queryString}` : ""}`;
  } catch {
    return undefined;
  }
};

export const sanitizeReferrerUrl = (value: string | null | undefined, internalOrigin?: string): string | undefined => {
  const sanitized = sanitizePageUrl(value);
  if (!sanitized) return undefined;
  try {
    const url = new URL(sanitized);
    return url.origin === new URL(SITE_URL).origin || url.origin === internalOrigin ? sanitized : url.origin;
  } catch {
    return undefined;
  }
};

export const shouldTrackPageView = (previousPage: string | undefined, nextPage: string | undefined): boolean =>
  Boolean(nextPage && nextPage !== previousPage);

export const enquiryEventForHref = (href: string): EnquiryEvent | null => {
  try {
    const url = new URL(href, "https://mwaleo.invalid");
    if (url.protocol === "tel:") return "phone_click";
    if (url.protocol === "whatsapp:" || ((url.protocol === "http:" || url.protocol === "https:") && ["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(url.hostname.toLowerCase()))) {
      return "whatsapp_click";
    }
  } catch {
    return null;
  }
  return null;
};

export const trackAnalyticsEvent = (eventName: EnquiryEvent, measurementId = GA_MEASUREMENT_ID): void => {
  if (!validMeasurementId(measurementId) || typeof window === "undefined") return;
  const target = window as AnalyticsWindow;
  target.dataLayer = target.dataLayer ?? [];
  target.gtag = target.gtag ?? function (...args: unknown[]) { target.dataLayer?.push(arguments); };
  const pageLocation = sanitizePageUrl(target.location?.href);
  target.gtag("set", {
    ...(pageLocation ? { page_location: pageLocation } : {}),
  });
  target.gtag("event", eventName, {
    ...(pageLocation ? { page_location: pageLocation } : {}),
  });
};

export const initializeAnalytics = (measurementId = GA_MEASUREMENT_ID): void => {
  if (!validMeasurementId(measurementId) || typeof window === "undefined") return;
  const target = window as AnalyticsWindow;
  if (target.__mwaleoAnalyticsMeasurementId === measurementId) return;
  target.dataLayer = target.dataLayer ?? [];
  target.gtag = target.gtag ?? function (...args: unknown[]) { target.dataLayer?.push(arguments); };
  const pageLocation = sanitizePageUrl(target.location?.href);
  const pageReferrer = sanitizeReferrerUrl(target.document?.referrer, target.location?.origin);
  target.gtag("js", new Date());
  target.gtag("config", measurementId, {
    send_page_view: false,
    ...(pageLocation ? { page_location: pageLocation } : {}),
    ...(pageReferrer ? { page_referrer: pageReferrer } : {}),
  });
  target.__mwaleoAnalyticsMeasurementId = measurementId;
};

export const trackPageView = (pageUrl: string, referrerUrl: string | undefined, measurementId = GA_MEASUREMENT_ID): void => {
  if (!validMeasurementId(measurementId) || typeof window === "undefined") return;
  const pageLocation = sanitizePageUrl(pageUrl);
  if (!pageLocation) return;
  const target = window as AnalyticsWindow;
  target.dataLayer = target.dataLayer ?? [];
  target.gtag = target.gtag ?? function (...args: unknown[]) { target.dataLayer?.push(arguments); };
  const pageReferrer = sanitizeReferrerUrl(referrerUrl, target.location?.origin);
  target.gtag("set", {
    page_location: pageLocation,
    ...(pageReferrer ? { page_referrer: pageReferrer } : {}),
  });
  target.gtag("event", "page_view", {
    page_location: pageLocation,
    ...(pageReferrer ? { page_referrer: pageReferrer } : {}),
  });
};

export const shouldTrackContactSubmission = (responseOk: boolean, botTrapFilled: boolean): boolean => responseOk && !botTrapFilled;

export const trackContactSubmissionSafely = (
  responseOk: boolean,
  botTrapFilled: boolean,
  track: () => void = () => trackAnalyticsEvent("contact_form_submit")
): void => {
  if (!shouldTrackContactSubmission(responseOk, botTrapFilled)) return;
  try {
    track();
  } catch {
    // An analytics failure must not change the result of a successfully sent enquiry.
  }
};
