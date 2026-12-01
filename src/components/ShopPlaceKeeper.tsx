"use client";

import { useEffect, useRef } from "react";
import { clearPlace, clearPlaceForListNavigation, clearPlaceForProduct, isRestorable, isWebNavigationHref, normalizeListingHref, readPlace, savePlace } from "@/lib/shopPlace";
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
const ShopPlaceKeeper = ({ href }: { href: string | null }) => {
  const cleanupState = useRef<{ cancelled: boolean } | null>(null);

  useEffect(() => {
    const store = session();
    if (!store) return;
    if (!href) {
      clearPlace(store);
      return;
    }
    if (cleanupState.current) cleanupState.current.cancelled = true;
    const currentCleanup = { cancelled: false };
    cleanupState.current = currentCleanup;
    let cancelRestore: (() => void) | undefined;
    let restoreFinished = false;
    let removeInputListeners: () => void = () => undefined;
    let navigatingToProduct: string | null = null;
    let returnFromPhoneAction = false;
    let phoneActionTimer: number | undefined;
    const resetPhoneAction = () => {
      returnFromPhoneAction = false;
      if (phoneActionTimer !== undefined) window.clearTimeout(phoneActionTimer);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const anchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (anchor && !isWebNavigationHref(anchor.href)) {
        returnFromPhoneAction = true;
        if (phoneActionTimer !== undefined) window.clearTimeout(phoneActionTimer);
        phoneActionTimer = window.setTimeout(resetPhoneAction, 30_000);
        return;
      }
      resetPhoneAction();
      navigatingToProduct = null;
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      const webAnchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (webAnchor) clearPlaceForListNavigation(store, Boolean(link));
      const product = link ? new URL(link.href, window.location.href).pathname : null;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        if (product) clearPlaceForProduct(store, product);
        return;
      }
      if (link && (link.target && link.target !== "_self" || link.hasAttribute("download"))) {
        if (product) clearPlaceForProduct(store, product);
        return;
      }
      if (!link) {
        if (readPlace(store)?.restore) clearPlace(store);
        return;
      }
      if (!product) return;
      navigatingToProduct = product;
      savePlace(store, { href, y: window.scrollY, product });
    };
    document.addEventListener("click", onClick, true);

    const onPageHide = (event: PageTransitionEvent) => {
      if (event.persisted || returnFromPhoneAction || navigatingToProduct) return;
      restoreFinished = true;
      cancelRestore?.();
      removeInputListeners();
      clearPlace(store);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      resetPhoneAction();
      if (event.persisted) navigatingToProduct = null;
    };
    const onVisibilityChange = () => {
      if (!document.hidden) resetPhoneAction();
    };
    const onAuxClick = (event: MouseEvent) => {
      if (event.button !== 1) return;
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      if (link) clearPlaceForProduct(store, new URL(link.href, window.location.href).pathname);
    };
    const onContextMenu = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      if (link) clearPlaceForProduct(store, new URL(link.href, window.location.href).pathname);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
      const link = (event.target as Element | null)?.closest?.("a[data-product-link]") as HTMLAnchorElement | null;
      if (link) clearPlaceForProduct(store, new URL(link.href, window.location.href).pathname);
    };
    document.addEventListener("auxclick", onAuxClick, true);
    document.addEventListener("contextmenu", onContextMenu, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const place = readPlace(store);
    if (place?.restore && isRestorable(place, href)) {
      if (place.y <= 0) {
        clearPlace(store);
        restoreFinished = true;
      } else {
        const removeListeners = () => {
          window.removeEventListener("pointerdown", stopForInput);
          window.removeEventListener("wheel", stopForInput);
          window.removeEventListener("touchstart", stopForInput);
          window.removeEventListener("keydown", stopForInput);
        };
        const stopForInput = (event: Event) => {
          if (restoreFinished) return;
          const anchor = (event.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
          if (anchor && !isWebNavigationHref(anchor.href)) return;
          resetPhoneAction();
          restoreFinished = true;
          cancelRestore?.();
          removeListeners();
          clearPlace(store);
        };
        removeInputListeners = removeListeners;
        window.addEventListener("pointerdown", stopForInput);
        window.addEventListener("wheel", stopForInput, { passive: true });
        window.addEventListener("touchstart", stopForInput, { passive: true });
        window.addEventListener("keydown", stopForInput);
        cancelRestore = restoreScroll(place.y, undefined, () => {
          restoreFinished = true;
          removeListeners();
          clearPlace(store);
        });
      }
    } else if (place?.restore) {
      clearPlace(store);
    }
    return () => {
      cancelRestore?.();
      removeInputListeners();
      const currentPlace = readPlace(store);
      if (
        currentPlace?.restore && currentPlace.href === href && !restoreFinished &&
        normalizeListingHref(`${window.location.pathname}${window.location.search}`) !== normalizeListingHref(href)
      ) {
        clearPlace(store);
      }
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onAuxClick, true);
      document.removeEventListener("contextmenu", onContextMenu, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resetPhoneAction();
      queueMicrotask(() => {
        const current = readPlace(store);
        if (!currentCleanup.cancelled && current?.restore && current.href === href) clearPlace(store);
      });
    };
  }, [href]);

  return null;
};

export default ShopPlaceKeeper;
