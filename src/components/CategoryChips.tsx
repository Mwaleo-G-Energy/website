"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { categoryHref, homeCategoryHref } from "@/lib/categoryPages";

export type Chip = { name: string; slug: string };

const chip = (active: boolean, size: string) =>
  `flex-shrink-0 whitespace-nowrap rounded-full ${size} font-medium transition-colors ${
    active ? "bg-brand-navy text-white" : "bg-gray-100 text-gray-700 hover:bg-brand-gold hover:text-brand-navy"
  }`;

// The category pills of the shop. They stay in place while the shopper switches category, with the current one marked,
// and on a phone the strip slides so the current pill is in view.
const CategoryChips = ({ chips, activeSlug, compact = false, homeQuery }: { chips: Chip[]; activeSlug: string | null; compact?: boolean; homeQuery?: string }) => {
  const nav = useRef<HTMLElement>(null);
  const home = homeQuery !== undefined;
  // On the homepage the pills share a phone row with the filter button, so they bleed only off the left edge and are tall enough to tap.
  const size = home ? "inline-flex min-h-10 items-center px-4 text-sm" : compact ? "px-3 py-1.5 text-xs md:px-5 md:py-2 md:text-sm" : "px-5 py-2 text-sm";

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
        ? "relative -ml-4 flex gap-2 overflow-x-auto py-0.5 pl-4 pr-6 scrollbar-hide [-webkit-mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)]"
        : "relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide md:mx-0 md:flex-wrap md:px-0 md:pb-2"}
    >
      <Link href={homeQuery === undefined ? "/shop" : homeCategoryHref("", homeQuery)} scroll={homeQuery === undefined} replace={homeQuery !== undefined} prefetch={homeQuery === undefined} aria-current={activeSlug === "" ? "page" : undefined} className={chip(activeSlug === "", size)}>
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
          className={chip(activeSlug === c.slug, size)}
        >
          {c.name}
        </Link>
      ))}
    </nav>
  );
};

export default CategoryChips;
