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
// come back with the product page's way back it puts them at that spot. It shows nothing.
const ShopPlaceKeeper = ({ href }: { href: string }) => {
  useEffect(() => {
    const store = session();
    if (!store) return;

    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        if (link) {
          try {
            store.removeItem("mwaleo-shop-place");
          } catch {
            // A browser that blocks session storage can still use the normal link.
          }
        }
        return;
      }
      if (link && (link.target && link.target !== "_self" || link.hasAttribute("download"))) return;
      if (!link) {
        if (readPlace(store)?.restore) clearRestore(store);
        return;
      }
      savePlace(store, { href, y: window.scrollY, product: new URL(link.href, window.location.href).pathname });
    };
    document.addEventListener("click", onClick, true);

    const onPageHide = () => {
      try {
        store.removeItem("mwaleo-shop-place");
      } catch {
        // A browser that blocks session storage can still use the normal link.
      }
    };
    window.addEventListener("pagehide", onPageHide);

    const place = readPlace(store);
    let cancelRestore: (() => void) | undefined;
    let removeInputListeners: () => void = () => undefined;
    if (place?.restore && isRestorable(place, href)) {
      let restored = false;
      const removeListeners = () => {
        window.removeEventListener("pointerdown", stopForInput);
        window.removeEventListener("wheel", stopForInput);
        window.removeEventListener("touchstart", stopForInput);
        window.removeEventListener("keydown", stopForInput);
      };
      const stopForInput = () => {
        if (restored) return;
        restored = true;
        cancelRestore?.();
        removeListeners();
        clearRestore(store);
      };
      removeInputListeners = removeListeners;
      window.addEventListener("pointerdown", stopForInput, { once: true });
      window.addEventListener("wheel", stopForInput, { passive: true, once: true });
      window.addEventListener("touchstart", stopForInput, { passive: true, once: true });
      window.addEventListener("keydown", stopForInput, { once: true });
      cancelRestore = restoreScroll(place.y, undefined, () => {
        restored = true;
        removeListeners();
        clearRestore(store);
      });
    } else if (place?.restore) {
      clearRestore(store);
    }
    return () => {
      cancelRestore?.();
      removeInputListeners();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [href]);

  return null;
};

export default ShopPlaceKeeper;
