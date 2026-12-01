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
export const SHOP_OPENING_HOURS = [
  {
    label: "Monday–Friday",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    opens: "08:00",
    closes: "18:30",
    display: "Monday–Friday: 8:00 AM–6:30 PM",
  },
  {
    label: "Saturday",
    dayOfWeek: ["Saturday"],
    opens: "10:00",
    closes: "18:00",
    display: "Saturday: 10:00 AM–6:00 PM",
  },
] as const;
