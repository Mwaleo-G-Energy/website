import Image from "next/image";
import Link from "next/link";
import type { SearchProduct } from "@/lib/productSearch";
import { searchEnquiryUrl } from "@/lib/whatsappOrder";
import { STOCK_STATUS_LABELS } from "@/components/ProductCard";
import { ChevronRightIcon, WhatsAppIcon } from "@/components/icons";

// Pieces the search box and the results page share, so a result reads the same in both.

export const SpecChips = ({ specs }: { specs: string[] }) =>
  specs.length > 0 ? (
    <span data-specs className="flex flex-wrap gap-1">
      {specs.map((spec) => (
        <span key={spec} className="rounded-full border border-gray-300 px-1.5 py-px text-[11px] font-semibold leading-4 text-gray-700">
          {spec}
        </span>
      ))}
    </span>
  ) : null;

// One product in the search box: picture, name, sizes, price and stock, all one link to the product.
export const SearchResultRow = ({ product, onPick }: { product: SearchProduct; onPick?: () => void }) => (
  <Link
    href={"/" + product.slug}
    onClick={onPick}
    data-search-result
    className="group flex items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors hover:bg-black/[0.04] focus-visible:bg-black/[0.04] dark:hover:bg-white/[0.06] dark:focus-visible:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none md:gap-4 md:px-3"
  >
    <span className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-md bg-brand-cream md:h-16 md:w-16">
      <Image src={product.imageUrl || "/product.png"} alt="" fill sizes="64px" className="object-contain p-1" />
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-4">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 dark:text-white">{product.name}</span>
        <SpecChips specs={product.specs} />
      </span>
      <span className="flex items-baseline gap-2 text-xs md:flex-col md:items-end md:gap-0.5 md:text-right">
        <span className="whitespace-nowrap text-sm font-bold text-brand-leaf dark:text-brand-gold">{product.priceLabel}</span>
        <span className="text-gray-600">{STOCK_STATUS_LABELS[product.stockStatus]}</span>
      </span>
    </span>
    <ChevronRightIcon className="hidden h-4 w-4 flex-shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5 motion-reduce:transition-none md:block" />
  </Link>
);

// Said above the results when the search settled for something near what was asked.
export const SearchNotes = ({ notes }: { notes: string[] }) =>
  notes.length > 0 ? (
    <div data-search-notes role="status" className="rounded-lg bg-[var(--sun-soft)] px-3 py-2 text-sm text-[var(--ink)]">
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  ) : null;

// Asking the shop directly, with the search already written in the message.
export const AskOnWhatsApp = ({ query, children }: { query: string; children?: React.ReactNode }) => {
  const href = searchEnquiryUrl(query);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-search-whatsapp
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-900 transition-colors hover:border-brand-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none"
    >
      <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
      {children ?? "Ask us on WhatsApp"}
    </a>
  );
};
