import { orderUrl } from "@/lib/whatsappOrder";
import { PHONE_URL } from "@/lib/contact";
import { PhoneIcon, WhatsAppIcon } from "@/components/icons";

// An alternative to checking out on the site: the shopper starts a WhatsApp chat with the shop, with the product already in it.
const OrderOnWhatsApp = ({ name, price, url, hasOptions }: { name: string; price?: number; url: string; hasOptions?: boolean }) => {
  const href = orderUrl({ name, price, url, hasOptions });
  if (!href && !PHONE_URL) return null;
  return (
    <div className="flex flex-col gap-1">
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Get a WhatsApp quote: ${name} (opens in a new tab)`}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-3 text-base font-semibold text-gray-900 transition-colors hover:border-brand-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
        >
          <WhatsAppIcon className="h-5 w-5 text-[#25D366]" />
          Get a WhatsApp quote
        </a>
      )}
      {PHONE_URL && (
        <a href={PHONE_URL} aria-label={`Call Mwaleo about ${name}`} className="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-medium text-gray-700 underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold">
          <PhoneIcon className="h-4 w-4" />
          Call Mwaleo
        </a>
      )}
    </div>
  );
};

export default OrderOnWhatsApp;
