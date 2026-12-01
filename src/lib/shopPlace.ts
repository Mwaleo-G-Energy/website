// Where a shopper was in the shop when they opened a product, so the product page can take them back to the same list: the same
// category, search or filters, and the same place on the page. Kept in the browser's session storage, so it goes when the tab closes.

export type ShopPlace = { href: string; y: number; product: string; restore: boolean };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "mwaleo-shop-place";
const MAX_HREF = 2000;
const URL_BASE = "https://mwaleo.invalid";

// A list in the shop: the home page, the shop, a category, or the deals, with any search or filters after a "?". Nothing else is
// accepted, so a saved address can never send a shopper to another site or another part of this one.
const LISTING = /^\/(?:shop(?:\/[\w~%.-]+)?|deals)?$/;
const PRODUCT = /^\/[\w~%.-]+$/;

export const normalizeListingHref = (href: unknown): string | null => {
  if (typeof href !== "string" || href.length > MAX_HREF || !href.startsWith("/")) return null;
  try {
    const parsed = new URL(href, URL_BASE);
    if (parsed.origin !== URL_BASE || parsed.hash || !LISTING.test(parsed.pathname)) return null;
    const entries = Array.from(parsed.searchParams.entries()).map(([key, value], order) => ({ key, value, order }));
    entries.sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : left.order - right.order));
    const search = new URLSearchParams();
    entries.forEach(({ key, value }) => search.append(key, value));
    const pathname = parsed.pathname.replace(/%[\da-f]{2}/gi, (escape) => escape.toUpperCase());
    const query = search.toString();
    const normalized = `${pathname}${query ? `?${query}` : ""}`;
    return normalized.length <= MAX_HREF ? normalized : null;
  } catch {
    return null;
  }
};

export const listingHref = (pathname: string, params: Record<string, string | string[] | undefined>): string | null => {
  try {
    const parsedPath = new URL(pathname, URL_BASE);
    if (parsedPath.origin !== URL_BASE || parsedPath.hash) return null;
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
      else if (typeof value === "string") search.append(key, value);
    }
    const query = search.toString();
    return normalizeListingHref(`${parsedPath.pathname}${query ? `?${query}` : ""}`);
  } catch {
    return null;
  }
};

export const parsePlace = (raw: string | null): ShopPlace | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ShopPlace> | null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { href, y, product, restore } = value;
    const normalizedHref = normalizeListingHref(href);
    if (!normalizedHref) return null;
    if (typeof y !== "number" || !Number.isFinite(y) || y < 0) return null;
    if (typeof product !== "string" || !PRODUCT.test(product)) return null;
    return { href: normalizedHref, y, product, restore: restore === true };
  } catch {
    return null;
  }
};

export const readPlace = (store: Store): ShopPlace | null => {
  try {
    return parsePlace(store.getItem(KEY));
  } catch {
    return null;
  }
};

export const savePlace = (store: Store, place: { href: string; y: number; product: string }): void => {
  try {
    store.setItem(KEY, JSON.stringify({ href: place.href, y: Math.round(place.y), product: place.product, restore: false }));
  } catch {
    // A browser that will not store anything just gives the plain way back to the shop.
  }
};

// The shopper pressed the way back: the list they land on should scroll to where they were.
export const markForRestore = (store: Store): void => {
  try {
    const place = readPlace(store);
    if (place) store.setItem(KEY, JSON.stringify({ ...place, restore: true }));
  } catch {
    // Nothing to do: they still land on the right list.
  }
};

export const backTarget = (place: ShopPlace | null, productPath: string): { href: string; label: string } => {
  if (!place || place.product !== productPath) return { href: "/shop", label: "Back to shop" };
  const label = place.href === "/" ? "Back to home" : place.href === "/shop" ? "Back to shop" : "Back to results";
  return { href: place.href, label };
};

// True for the list the shopper chose to go back to, so the page scrolls to where they were once.
export const isRestorable = (place: ShopPlace | null, href: string): boolean => {
  const savedHref = place ? normalizeListingHref(place.href) : null;
  const currentHref = normalizeListingHref(href);
  return Boolean(place?.restore && savedHref && currentHref && savedHref === currentHref);
};

export const clearPlace = (store: Store): void => {
  try {
    store.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
};

export const clearPlaceForProduct = (store: Store, product: string): void => {
  try {
    if (readPlace(store)?.product === product) clearPlace(store);
  } catch {
    // Nothing to do.
  }
};

export const isWebNavigationHref = (href: string): boolean => {
  try {
    const protocol = new URL(href, URL_BASE).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
};

// Keep the saved list only while the shopper stays in the product flow or follows its return link.
export const handleProductPageNavigation = (
  store: Store,
  currentProduct: string,
  destination: string,
  options: { isProductLink: boolean; isReturnLink: boolean },
): boolean => {
  const place = readPlace(store);
  if (!place) return false;
  if (options.isReturnLink) return true;

  let destinationPath: string;
  try {
    const parsed = new URL(destination, URL_BASE);
    if (parsed.origin !== URL_BASE) {
      clearPlace(store);
      return false;
    }
    destinationPath = parsed.pathname;
  } catch {
    clearPlace(store);
    return false;
  }

  if (destinationPath === currentProduct) return false;
  if (options.isProductLink && place.product === currentProduct && PRODUCT.test(destinationPath)) {
    savePlace(store, { href: place.href, y: place.y, product: destinationPath });
    return true;
  }
  clearPlace(store);
  return false;
};
