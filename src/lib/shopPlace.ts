// Where a shopper was in the shop when they opened a product, so the product page can take them back to the same list: the same
// category, search or filters, and the same place on the page. Kept in the browser's session storage, so it goes when the tab closes.

export type ShopPlace = { href: string; y: number; product: string; restore: boolean };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "mwaleo-shop-place";
const MAX_HREF = 2000;

// A list in the shop: the home page, the shop, a category, or the deals, with any search or filters after a "?". Nothing else is
// accepted, so a saved address can never send a shopper to another site or another part of this one.
const LISTING = /^\/(?:shop(?:\/[\w~%.-]+)?|deals)?$/;
const PRODUCT = /^\/[\w~%.-]+$/;

const isListingHref = (href: unknown): href is string => {
  if (typeof href !== "string" || href.length > MAX_HREF) return false;
  try {
    const parsed = new URL(href, "https://mwaleo.invalid");
    return (
      parsed.origin === "https://mwaleo.invalid" &&
      !parsed.hash &&
      LISTING.test(parsed.pathname) &&
      href === `${parsed.pathname}${parsed.search}`
    );
  } catch {
    return false;
  }
};

export const listingHref = (pathname: string, params: Record<string, string | string[] | undefined>): string => {
  const parsedPath = new URL(pathname, "https://mwaleo.invalid");
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
    else if (typeof value === "string") search.append(key, value);
  }
  const query = search.toString();
  return `${parsedPath.pathname}${query ? `?${query}` : ""}`;
};

export const parsePlace = (raw: string | null): ShopPlace | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ShopPlace> | null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { href, y, product, restore } = value;
    if (!isListingHref(href)) return null;
    if (typeof y !== "number" || !Number.isFinite(y) || y < 0) return null;
    if (typeof product !== "string" || !PRODUCT.test(product)) return null;
    return { href, y, product, restore: restore === true };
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
export const isRestorable = (place: ShopPlace | null, href: string): boolean =>
  Boolean(place && place.restore && place.href === href);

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
