"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatPrice, type Bounds } from "@/lib/priceRange";
import { ChevronRightIcon, FilterIcon } from "@/components/icons";

// Builds the address for a changed choice. An empty value removes the choice, and the page number is
// always dropped, so a filter that shortens the list can never leave the shopper on a page past its end.
export const nextUrl = (
  pathname: string,
  current: URLSearchParams,
  changes: Record<string, string>
): string => {
  const params = new URLSearchParams(current);
  for (const [key, value] of Object.entries(changes)) {
    if (value === "") params.delete(key);
    else params.set(key, value);
  }
  params.delete("page");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
};

// A price typed by a shopper: keeps whole numbers, strips commas, spaces and "KES", drops anything else.
export const cleanPrice = (raw: string): string => {
  const trimmed = raw.replace(/kes/gi, "").replace(/[,\s]/g, "");
  return /^\d+$/.test(trimmed) ? String(parseInt(trimmed, 10)) : "";
};

// A minimum above the maximum would show nothing, so the two are swapped.
export const orderedPrices = (min: string, max: string): { min: string; max: string } =>
  min !== "" && max !== "" && Number(min) > Number(max) ? { min: max, max: min } : { min, max };

const SORTS = [
  { value: "desc created", label: "Newest first" },
  { value: "asc price", label: "Price: low to high" },
  { value: "desc price", label: "Price: high to low" },
];

const field =
  "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-gold";
const label = "mb-1 block text-xs font-medium text-gray-600";

// `leading` puts other controls (the homepage category pills) first: in one row with a compact filter button on a phone, above price and sort on larger screens.
const Filter = ({ bounds, leading }: { bounds?: Bounds | null; leading?: React.ReactNode }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { replace } = useRouter();
  const [pending, startTransition] = useTransition();
  const update = (url: string) => startTransition(() => replace(url, { scroll: false }));

  const sort = searchParams.get("sort") ?? "";
  const min = searchParams.get("min") ?? "";
  const max = searchParams.get("max") ?? "";
  const hasPrice = min !== "" || max !== "";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const priceControl = useRef<HTMLDivElement>(null);
  const priceButton = useRef<HTMLButtonElement>(null);
  const closePrice = () => {
    setPriceOpen(false);
    priceButton.current?.focus({ preventScroll: true });
  };
  const chosenMin = cleanPrice(min);
  const chosenMax = cleanPrice(max);
  const priceSummary = chosenMin && chosenMax
    ? `${formatPrice(Number(chosenMin))} – ${formatPrice(Number(chosenMax)).replace("KES ", "")}`
    : chosenMin ? `From ${formatPrice(Number(chosenMin))}`
    : chosenMax ? `Up to ${formatPrice(Number(chosenMax))}` : "";

  useEffect(() => {
    if (!priceOpen) return;
    priceControl.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!priceControl.current?.contains(event.target as Node)) setPriceOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPriceOpen(false);
        priceButton.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [priceOpen]);
  const activeCount = Number(hasPrice) + Number(Boolean(sort));

  const applyPrice = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    closePrice();
    update(
      nextUrl(
        pathname,
        searchParams,
        orderedPrices(cleanPrice(String(data.get("min") ?? "")), cleanPrice(String(data.get("max") ?? "")))
      )
    );
  };

  return (
    <div className="space-y-3 md:space-y-5" aria-busy={pending}>
      <p role="status" className="sr-only">{pending ? "Updating products." : ""}</p>
      {leading ? (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{leading}</div>
          <button
            type="button"
            className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold md:hidden"
            aria-label={`Filter and sort${activeCount > 0 ? `, ${activeCount} active` : ""}`}
            aria-expanded={mobileOpen}
            aria-controls="shop-filter-panel"
            onClick={() => setMobileOpen((open) => !open)}
          >
            <FilterIcon className="h-5 w-5" />
            {activeCount > 0 && (
              <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-gold px-1 text-[11px] font-semibold text-brand-black">{activeCount}</span>
            )}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between border border-gray-300 bg-white px-3 text-left text-sm font-semibold text-gray-900 md:hidden"
          aria-expanded={mobileOpen}
          aria-controls="shop-filter-panel"
          onClick={() => setMobileOpen((open) => !open)}
        >
          <span>Filter &amp; sort{activeCount > 0 ? ` · ${activeCount} active` : ""}</span>
          <span aria-hidden="true">{mobileOpen ? "−" : "+"}</span>
        </button>
      )}
      <div id="shop-filter-panel" className={`${mobileOpen ? "flex" : "hidden"} flex-col gap-4 border border-gray-200 bg-[var(--surface)] p-3 md:flex md:flex-row md:items-center md:justify-between md:border-0 md:bg-transparent md:p-0`}>
        <div ref={priceControl} className="relative min-w-0">
          <button
            ref={priceButton}
            type="button"
            aria-expanded={priceOpen}
            aria-controls="price-filter-popover"
            aria-haspopup="dialog"
            onClick={() => setPriceOpen((open) => !open)}
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-800 hover:border-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold"
          >
            Price
            {priceSummary && <span className="max-w-52 truncate text-xs font-normal text-gray-600">{priceSummary}</span>}
            <ChevronRightIcon className={`h-3.5 w-3.5 shrink-0 text-gray-500 ${priceOpen ? "-rotate-90" : "rotate-90"}`} />
          </button>
          <form
            key={`${min}|${max}`}
            id="price-filter-popover"
            role="dialog"
            aria-label="Price range"
            hidden={!priceOpen}
            onSubmit={applyPrice}
            className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-3.5rem)] rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="filter-min" className={label}>Min price</label>
                <input id="filter-min" name="min" type="text" inputMode="numeric" defaultValue={min} placeholder={bounds ? formatPrice(bounds.min).replace("KES ", "") : "Any"} className={`${field} min-h-11 w-full min-w-0`} />
              </div>
              <div>
                <label htmlFor="filter-max" className={label}>Max price</label>
                <input id="filter-max" name="max" type="text" inputMode="numeric" defaultValue={max} placeholder={bounds ? formatPrice(bounds.max).replace("KES ", "") : "Any"} className={`${field} min-h-11 w-full min-w-0`} />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              {hasPrice ? <Link href={nextUrl(pathname, searchParams, { min: "", max: "" })} scroll={false} replace onClick={closePrice} className="inline-flex min-h-11 items-center text-sm text-gray-600 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold">Clear</Link> : <span className="text-xs text-gray-500">Prices in KES</span>}
              <button type="submit" className="min-h-11 rounded-md bg-brand-navy px-4 text-sm font-medium text-white hover:bg-brand-gold hover:text-brand-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold">Apply</button>
            </div>
          </form>
        </div>

      {/* On larger screens the label sits beside the select, so Sort lines up with the Price button. */}
      <div className="md:flex md:items-center md:gap-3">
        <label htmlFor="filter-sort" className={`${label} md:mb-0 md:whitespace-nowrap md:text-sm`}>Sort by</label>
        <select
          key={sort}
          id="filter-sort"
          name="sort"
          defaultValue={sort}
          className={`${field} min-h-11 w-full sm:w-52`}
          onChange={(e) => update(nextUrl(pathname, searchParams, { sort: e.target.value }))}
        >
          <option value="">Default</option>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>
      </div>
    </div>
  );
};

export default Filter;
