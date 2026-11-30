"use client";

import { useEffect } from "react";
import { clearRestore, isRestorable, readPlace, savePlace } from "@/lib/shopPlace";
import { restoreScroll } from "@/lib/scrollRestore";

// The browser's own storage can be switched off, so it is never taken for granted.
const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

// Sits on every list of products. When the shopper opens a product it remembers which list and how far down they were, and when they
// come back with the product page's way back it puts them at that spot. It adds one listener to the page and shows nothing.
const ShopPlaceKeeper = () => {
  useEffect(() => {
    const store = session();
    if (!store) return;

    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      if (!link) return;
      savePlace(store, {
        href: `${window.location.pathname}${window.location.search}`,
        y: window.scrollY,
        product: new URL(link.href, window.location.href).pathname,
      });
    };
    document.addEventListener("click", onClick, true);

    const place = readPlace(store);
    if (place && isRestorable(place, window.location.pathname, window.location.search)) {
      clearRestore(store);
      restoreScroll(place.y);
    }
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
};

export default ShopPlaceKeeper;
