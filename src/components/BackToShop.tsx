"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { backTarget, clearPlace, handleProductPageNavigation, isWebNavigationHref, markForRestore, normalizeListingHref, readPlace } from "@/lib/shopPlace";

const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

// The way back from a product to the list it was opened from, with that list's category, search and filters and the shopper's place on
// it. A product opened directly (a link from a message, a search engine) has no list behind it, so this goes to the main shop.
// Until the page knows which, it is a plain link to the shop, so it works before any script runs.
const BackToShop = ({ productPath }: { productPath: string }) => {
  const [target, setTarget] = useState({ href: "/shop", label: "Back to shop", fromList: false });
  const effectMounted = useRef(false);
  const effectProductPath = useRef<string | null>(null);

  useEffect(() => {
    const store = session();
    const currentProductPath = new URL(productPath, window.location.href).pathname;
    let place = store ? readPlace(store) : null;
    if (store && place && (place.restore || place.product !== currentProductPath)) {
      clearPlace(store);
      place = null;
    }
    effectMounted.current = true;
    effectProductPath.current = currentProductPath;
    const where = backTarget(place, currentProductPath);
    setTarget({ ...where, fromList: place !== null && place.product === currentProductPath });

    if (!store) return;
    let preservePlaceFor: string | null = null;
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      ) return;
      const link = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!link || link.hasAttribute("download")) return;
      if (!isWebNavigationHref(link.href)) return;
      preservePlaceFor = null;
      if (link.target && link.target !== "_self") return;
      const destination = link.origin === window.location.origin ? `${link.pathname}${link.search}${link.hash}` : link.href;
      const preservePlace = handleProductPageNavigation(store, currentProductPath, destination, link.hasAttribute("data-product-return"));
      preservePlaceFor = preservePlace ? destination : null;
    };
    const onPopState = () => {
      const saved = readPlace(store);
      const address = `${window.location.pathname}${window.location.search}`;
      if (saved?.product === currentProductPath && normalizeListingHref(address) === saved.href) {
        markForRestore(store);
        preservePlaceFor = `${address}${window.location.hash}`;
      }
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      effectMounted.current = false;
      queueMicrotask(() => {
        if (effectMounted.current && effectProductPath.current === currentProductPath) return;
        const currentAddress = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (preservePlaceFor !== currentAddress) clearPlace(store);
      });
    };
  }, [productPath]);

  return (
    <Link
      href={target.href}
      scroll={!target.fromList}
      data-product-return={target.fromList ? "" : undefined}
      onClick={(event) => {
        const store = session();
        if (
          store && target.fromList && event.button === 0 && !event.metaKey && !event.ctrlKey &&
          !event.shiftKey && !event.altKey && !event.defaultPrevented
        ) markForRestore(store);
      }}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm pr-3 text-sm font-medium text-gray-800 hover:text-brand-leaf-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
    >
      <ChevronLeftIcon className="h-4 w-4" />
      {target.label}
    </Link>
  );
};

export default BackToShop;
