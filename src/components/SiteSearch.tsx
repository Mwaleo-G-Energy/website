"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { registerSearchField, useSearchStore } from "@/hooks/useSearchStore";
import { SUGGESTIONS, searchProducts, workingSuggestions, type SearchProduct } from "@/lib/productSearch";
import { loadSearchIndex } from "@/lib/searchIndexClient";
import { isTypingOrControl } from "@/lib/keyboard";
import { AskOnWhatsApp, SearchNotes, SearchResultRow } from "@/components/SearchResults";
import { CloseIcon, SearchIcon } from "@/components/icons";

// How many products the box shows before "View all".
export const BOX_RESULTS = 5;

export const resultsHref = (query: string) => `/search?q=${encodeURIComponent(query.trim())}`;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// The search box, on every page. On phones it is a sheet that rises from the bottom; on wider screens a panel in the middle of the
// screen, with keyboard hints. It is always in the page but hidden until opened, so the field can be focused inside the very tap that
// opens it (phones only raise the keyboard then). The product list is fetched the first time it opens.
const SiteSearch = () => {
  const { open, openSearch, closeSearch } = useSearchStore();
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<SearchProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  // Reopening selects the last search, so typing replaces it.
  useEffect(() => registerSearchField(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }), []);

  // A new page closes the box. Focus stays on the new page rather than going back to the button that opened it.
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (firstPath.current === pathname) return;
    firstPath.current = pathname;
    useSearchStore.getState().closeSearch({ restoreFocus: false });
  }, [pathname]);

  useEffect(() => {
    if (!open || products) return;
    let live = true;
    setFailed(false);
    loadSearchIndex()
      .then((list) => live && setProducts(list))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, products, attempt]);

  // "/" or Ctrl+K (Cmd+K on a Mac) opens the box from anywhere, as on most shops and docs sites.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (useSearchStore.getState().open) return;
      const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingOrControl(event.target);
      const commandK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (!slash && !commandK) return;
      event.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSearch]);

  // The page behind does not scroll while the box is open.
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);

  const outcome = useMemo(() => (products ? searchProducts(products, query) : null), [products, query]);
  const suggestions = useMemo(() => (products ? workingSuggestions(products) : SUGGESTIONS), [products]);
  const typed = query.trim();
  const shown = outcome ? outcome.hits.slice(0, BOX_RESULTS) : [];
  const pick = () => closeSearch({ restoreFocus: false });

  const resultLinks = () => Array.from(results.current?.querySelectorAll<HTMLAnchorElement>("a[data-search-result]") ?? []);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const links = resultLinks();
      if (links.length === 0) return;
      const at = links.indexOf(document.activeElement as HTMLAnchorElement);
      event.preventDefault();
      if (event.key === "ArrowDown") links[Math.min(at + 1, links.length - 1)].focus();
      else if (at <= 0) field.current?.focus();
      else links[at - 1].focus();
      return;
    }
    // Tab stays inside the box while it is open.
    if (event.key === "Tab" && dialog.current) {
      const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === field.current);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!typed) return;
    pick();
    router.push(resultsHref(typed));
  };

  return (
    <div
      data-site-search
      data-open={open || undefined}
      aria-hidden={open ? undefined : true}
      className={`fixed inset-0 z-[60] transition-opacity duration-200 motion-reduce:transition-none ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <div aria-hidden="true" onClick={() => closeSearch()} className="absolute inset-0 bg-black/45" />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Search products"
        onKeyDown={onKeyDown}
        className={`absolute inset-x-0 bottom-0 top-[max(2.5rem,calc(env(safe-area-inset-top)+1rem))] flex flex-col overflow-hidden rounded-t-2xl bg-[var(--page)] shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.45)] transition-transform duration-200 ease-out motion-reduce:transition-none md:inset-x-auto md:bottom-auto md:left-1/2 md:top-[10vh] md:max-h-[80vh] md:w-[min(46rem,calc(100vw-4rem))] md:-translate-x-1/2 md:rounded-2xl md:border md:border-gray-200 md:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.5)] ${
          open ? "translate-y-0" : "translate-y-full md:translate-y-2"
        }`}
      >
        {/* A grab handle, so the sheet reads as a sheet on phones */}
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-gray-300 md:hidden" />
        <form role="search" action="/search" onSubmit={onSubmit} className="flex items-center gap-2 border-b border-gray-200 px-4 py-3 md:gap-3 md:px-5 md:py-4">
          <SearchIcon className="h-5 w-5 flex-shrink-0 text-gray-500 md:h-6 md:w-6" />
          <input
            ref={field}
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            tabIndex={open ? 0 : -1}
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Search products by model, size or type"
            placeholder="Model, kW, kWh or product"
            className="min-w-0 flex-1 bg-transparent text-base text-gray-900 outline-none placeholder:text-gray-500 dark:text-white md:text-lg [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                field.current?.focus();
              }}
              aria-label="Clear search"
              tabIndex={open ? 0 : -1}
              className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-gray-500 hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold dark:hover:bg-white/10"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => closeSearch()}
            tabIndex={open ? 0 : -1}
            className="min-h-11 flex-shrink-0 px-1 text-sm font-semibold text-brand-leaf-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold dark:text-brand-gold md:hidden"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => closeSearch()}
            tabIndex={open ? 0 : -1}
            className="hidden flex-shrink-0 rounded-md border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold md:block"
          >
            Esc
          </button>
        </form>

        {/* Only the field stays in the page while the box is closed, out of the tab order, so it can still take focus on opening. */}
        {open && (
        <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-3">
          {failed ? (
            <div data-search-state="error" className="space-y-3 px-2 py-4 text-sm text-gray-700">
              <p>Search could not load. Check your connection and try again.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="min-h-11 rounded-lg border border-gray-900 px-4 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  Try again
                </button>
                {typed && (
                  <Link href={resultsHref(typed)} onClick={pick} className="inline-flex min-h-11 items-center px-2 font-semibold underline underline-offset-4">
                    Open the results page
                  </Link>
                )}
              </div>
            </div>
          ) : !typed ? (
            <div data-search-state="start" className="space-y-3 px-2 py-2">
              <p className="text-sm text-gray-600">Search by model code, size or type.</p>
              <ul className="flex flex-wrap gap-2" aria-label="Suggested searches">
                {suggestions.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(s);
                        field.current?.focus();
                      }}
                      className="min-h-10 rounded-full border border-gray-300 px-3.5 text-sm font-medium text-gray-800 transition-colors hover:border-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : !outcome ? (
            <p data-search-state="loading" role="status" className="px-2 py-4 text-sm text-gray-600">
              Loading products…
            </p>
          ) : outcome.hits.length === 0 ? (
            <div data-search-state="empty" className="space-y-3 px-2 py-4">
              <p className="text-sm text-gray-800">
                No products match <strong>“{typed}”</strong>. Try a model code such as IVEM6048, or a size such as 6 kW.
              </p>
              <AskOnWhatsApp query={typed}>Ask us about “{typed}” on WhatsApp</AskOnWhatsApp>
            </div>
          ) : (
            <div data-search-state="results" className="space-y-2">
              <div className="px-1">
                <SearchNotes notes={outcome.notes} />
              </div>
              <ul ref={results} aria-label={`${outcome.hits.length} matching products`}>
                {shown.map((product, at) => (
                  <li key={product.id}>
                    {at === outcome.exact && outcome.exact > 0 && (
                      <p className="px-3 pb-1 pt-3 text-xs font-semibold text-gray-500">Closest sizes</p>
                    )}
                    <SearchResultRow product={product} onPick={pick} />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-2 pt-3">
                {outcome.hits.length > BOX_RESULTS ? (
                  <Link
                    href={resultsHref(typed)}
                    onClick={pick}
                    data-search-all
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-leaf-ink underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold dark:text-brand-gold"
                  >
                    View all {outcome.hits.length} results
                  </Link>
                ) : (
                  <span className="px-2 text-xs text-gray-500">
                    {outcome.hits.length === 1 ? "1 product" : `${outcome.hits.length} products`}
                  </span>
                )}
                {outcome.notes.length > 0 && <AskOnWhatsApp query={typed} />}
              </div>
            </div>
          )}
        </div>
        )}

        <p aria-hidden="true" className="hidden border-t border-gray-200 px-5 py-2.5 text-xs text-gray-500 md:block">
          <kbd className="font-sans font-semibold">↑</kbd> <kbd className="font-sans font-semibold">↓</kbd> to move ·{" "}
          <kbd className="font-sans font-semibold">Enter</kbd> to open ·{" "}
          <kbd className="font-sans font-semibold">Esc</kbd> to close
        </p>
      </div>
    </div>
  );
};

export default SiteSearch;
