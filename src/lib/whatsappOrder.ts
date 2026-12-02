import { formatKes } from "@/lib/delivery";
import { WHATSAPP_URL } from "@/lib/contact";

type OrderProduct = { name: string; price?: number; url: string; hasOptions?: boolean };

// The chat the shopper starts when they order on WhatsApp. It names the product and gives the page, so nobody has to describe it.
export const orderMessage = ({ name, price, url, hasOptions }: OrderProduct): string =>
  [
    "Hello Mwaleo Green Energy, I would like a quote for:",
    "",
    name,
    ...(typeof price === "number" && Number.isFinite(price) && price > 0 ? [`Price: ${formatKes(price)}`] : []),
    url,
    ...(hasOptions ? ["", "Please tell me which options are available."] : []),
  ].join("\n");

// A name from Wix can hold half of an emoji, which encodeURIComponent refuses. Broken characters are replaced first.
export const wellFormed = (text: string): string => text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");

export const orderUrl = (product: OrderProduct): string | undefined =>
  WHATSAPP_URL ? `${WHATSAPP_URL}?text=${encodeURIComponent(wellFormed(orderMessage(product)))}` : undefined;
