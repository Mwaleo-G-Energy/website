"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { categoryHref, homeCategoryHref } from "@/lib/categoryPages";

export type Chip = { name: string; slug: string };

const chip = (active: boolean, size: string) =>
  `flex-shrink-0 whitespace-nowrap rounded-full ${size} font-medium transition-colors ${
    active ? "bg-brand-navy text-white" : "bg-gray-100 text-gray-700 hover:bg-brand-gold hover:text-brand-navy"
  }`;

// Homepage pills share the selected and unselected colours of the product option choices, so a choice looks the same everywhere, in both themes.
const homePill = (active: boolean) =>
  `inline-flex min-h-10 flex-shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold motion-reduce:transition-none md:min-h-11 md:px-5 md:text-[15px] ${
    active
      ? "border-[var(--choice-on-bg)] bg-[var(--choice-on-bg)] font-semibold text-[var(--choice-on-text)]"
      : "border-gray-300 bg-[var(--choice-bg)] font-medium text-[var(--choice-text)] hover:border-gray-500"
  }`;

// The category pills of the shop. They stay in place while the shopper switches category, with the current one marked,
// and on a phone the strip slides so the current pill is in view.
const CategoryChips = ({ chips, activeSlug, compact = false, homeQuery }: { chips: Chip[]; activeSlug: string | null; compact?: boolean; homeQuery?: string }) => {
  const nav = useRef<HTMLElement>(null);
  const home = homeQuery !== undefined;
  const size = compact ? "px-3 py-1.5 text-xs md:px-5 md:py-2 md:text-sm" : "px-5 py-2 text-sm";
  const style = (active: boolean) => (home ? homePill(active) : chip(active, size));

  useEffect(() => {
    const strip = nav.current;
    const current = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !current) return;
    // Only the strip itself moves, never the page behind it.
    const target = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    strip.scrollTo({ left: Math.max(0, target), behavior: calm ? "auto" : "smooth" });
  }, [activeSlug]);

  return (
    <nav
      ref={nav}
      aria-label="Categories"
      className={home
        // On a phone the row shares its line with the filter button: it bleeds off the left edge only and fades out on the right.
        ? "relative -ml-4 flex gap-2 overflow-x-auto py-0.5 pl-4 pr-6 scrollbar-hide [-webkit-mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] md:ml-0 md:flex-wrap md:gap-2.5 md:overflow-visible md:px-0 md:py-0 md:[-webkit-mask-image:none] md:[mask-image:none]"
        : "relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide md:mx-0 md:flex-wrap md:px-0 md:pb-2"}
    >
      <Link href={homeQuery === undefined ? "/shop" : homeCategoryHref("", homeQuery)} scroll={homeQuery === undefined} replace={homeQuery !== undefined} prefetch={homeQuery === undefined} aria-current={activeSlug === "" ? "page" : undefined} className={style(activeSlug === "")}>
        {homeQuery === undefined ? "All products" : "All categories"}
      </Link>
      {chips.map((c) => (
        <Link
          key={c.slug}
          href={homeQuery === undefined ? categoryHref(c.slug) : homeCategoryHref(c.slug, homeQuery)}
          scroll={homeQuery === undefined}
          replace={homeQuery !== undefined}
          prefetch={homeQuery === undefined}
          aria-current={activeSlug === c.slug ? "page" : undefined}
          className={style(activeSlug === c.slug)}
        >
          {c.name}
        </Link>
      ))}
    </nav>
  );
};

export default CategoryChips;
