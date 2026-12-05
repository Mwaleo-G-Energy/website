const DEFAULT_CONTACT_NUMBER = "254717338060";
const internationalNumber = (value: string | undefined, fallback: string): string | undefined => {
  const configured = value?.trim();
  if (!configured) return fallback;
  return /^[1-9]\d{7,14}$/.test(configured) ? configured : fallback;
};

export const WHATSAPP_NUMBER = internationalNumber(process.env.NEXT_PUBLIC_MWALEO_WHATSAPP_NUMBER, DEFAULT_CONTACT_NUMBER);
export const WHATSAPP_URL = WHATSAPP_NUMBER ? `https://wa.me/${WHATSAPP_NUMBER}` : undefined;
export const PHONE_NUMBER = internationalNumber(process.env.NEXT_PUBLIC_MWALEO_PHONE_NUMBER, DEFAULT_CONTACT_NUMBER);
export const PHONE_URL = PHONE_NUMBER ? `tel:+${PHONE_NUMBER}` : undefined;
export const SHOP_ADDRESS = "Gaberone Plaza, 3rd Floor, Rm T17, Nairobi CBD";
export const KILIFI_ADDRESS = "Olaitiptip Market, Kilifi Town";
export const KILIFI_HOURS_NOTE = "Opening hours are not confirmed yet. Call before visiting.";
export const SECOND_PHONE_NUMBER = "254755365561";
export const SECOND_PHONE_URL = `tel:+${SECOND_PHONE_NUMBER}`;

// Writes a Kenyan number the way people dial it locally: 254717338060 → 0717 338 060.
export const localPhone = (number: string): string =>
  /^254\d{9}$/.test(number) ? `0${number.slice(3, 6)} ${number.slice(6, 9)} ${number.slice(9)}` : `+${number}`;

export const CALL_LINKS = [PHONE_NUMBER, SECOND_PHONE_NUMBER]
  .filter((number, i, all): number is string => Boolean(number) && all.indexOf(number) === i)
  .map((number) => ({ href: `tel:+${number}`, label: `Call ${localPhone(number)}` }));
const displayTime = (time: string): string => {
  const [hourPart, minute] = time.split(":");
  const hour = Number(hourPart);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${minute} ${period}`;
};

export const SUNDAY_HOURS_NOTE = "Sunday: Hours are not confirmed. Contact us before visiting.";

// Store times are local to the Nairobi business location.
const confirmedOpeningHours = [
  {
    label: "Monday–Friday",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    opens: "08:00",
    closes: "18:30",
  },
  {
    label: "Saturday",
    dayOfWeek: ["Saturday"],
    opens: "10:00",
    closes: "18:00",
  },
] as const;

export const SHOP_OPENING_HOURS = confirmedOpeningHours.map((hours) => ({
  ...hours,
  display: `${hours.label}: ${displayTime(hours.opens)}–${displayTime(hours.closes)}`,
}));
