import { orderUrl } from "@/lib/whatsappOrder";
import { WhatsAppIcon } from "@/components/icons";

// An alternative to checking out on the site: the shopper starts a WhatsApp chat with the shop, with the product already in it.
// `compact` is for product cards, which are half a phone screen wide: a shorter label that stays on one line.
const OrderOnWhatsApp = ({ name, price, url, hasOptions, compact = false }: { name: string; price?: number; url: string; hasOptions?: boolean; compact?: boolean }) => {
  const href = orderUrl({ name, price, url, hasOptions });
  if (!href) return null;
  const label = compact ? "WhatsApp quote" : "Get a WhatsApp quote";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}: ${name} (opens in a new tab)`}
      data-wa-cta
      className={`flex min-h-12 w-full items-center justify-center rounded-lg border border-gray-300 bg-white font-semibold text-gray-900 transition-colors hover:border-brand-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold ${
        compact ? "gap-1.5 whitespace-nowrap px-2 py-2 text-sm" : "gap-2 px-5 py-3 text-base"
      }`}
    >
      <WhatsAppIcon className={compact ? "h-4 w-4 shrink-0 text-[#25D366]" : "h-5 w-5 text-[#25D366]"} />
      {label}
    </a>
  );
};

export default OrderOnWhatsApp;
