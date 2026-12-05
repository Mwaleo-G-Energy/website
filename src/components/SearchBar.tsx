"use client";

import Link from "next/link";
import { useSearchStore } from "@/hooks/useSearchStore";
import { SearchIcon } from "@/components/icons";

// The search field in the header. Tapping it opens the search box. It is a link to the results page, so it still works before the
// page's scripts have loaded or if they fail.
const SearchBar = () => {
  const openSearch = useSearchStore((state) => state.openSearch);

  return (
    <Link
      href="/search"
      data-search-trigger
      aria-haspopup="dialog"
      onClick={(event) => {
        event.preventDefault();
        openSearch();
      }}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg bg-gray-100 px-4 py-2.5 text-gray-600 transition-colors hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none"
    >
      <SearchIcon className="h-4 w-4 flex-shrink-0" />
      <span className="min-w-0 flex-1 truncate">Search by model, kW or kWh</span>
      <kbd aria-hidden="true" className="hidden rounded border border-gray-300 px-1.5 font-sans text-xs font-semibold text-gray-500 md:inline">/</kbd>
    </Link>
  );
};

export default SearchBar;

// A round search button for headers with no room for the field, such as the homepage's.
export const SearchButton = ({ className = "" }: { className?: string }) => {
  const openSearch = useSearchStore((state) => state.openSearch);

  return (
    <Link
      href="/search"
      data-search-trigger
      aria-haspopup="dialog"
      aria-label="Search products"
      onClick={(event) => {
        event.preventDefault();
        openSearch();
      }}
      className={`grid h-11 w-11 place-items-center rounded-full text-current transition-colors hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none ${className}`}
    >
      <SearchIcon className="h-5 w-5" />
    </Link>
  );
};
