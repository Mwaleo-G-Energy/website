import { isDeliveryLine } from "./delivery";

export const QUOTE_PRICE_LABEL = "Price on request";
export const QUOTE_CART_NOTICE = "Remove items marked “Price on request” before checking out.";

export function positivePrice(value: string | number | undefined | null): number | null {
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0.01 ? amount : null;
}

type WixPrice = { price?: number | null; discountedPrice?: number | null };

export function productPrice(data?: WixPrice | null): number | null {
  return positivePrice(data?.discountedPrice ?? data?.price);
}

export function variantPrice(data: WixPrice | undefined, managed: boolean, basePrice: number | null) {
  return managed ? productPrice(data) : basePrice;
}

type CartLine = {
  productName?: { original?: string | null };
  catalogReference?: { catalogItemId?: string | null };
  price?: { amount?: string | null; formattedAmount?: string | null };
  priceUndetermined?: boolean | null;
};

const cartAmount = (line: CartLine): number | null =>
  line.priceUndetermined ? null : positivePrice(line.price?.amount);

export function cartLinePrice(line: CartLine): string {
  const amount = cartAmount(line);
  return amount === null ? QUOTE_PRICE_LABEL : line.price?.formattedAmount || `KES ${amount}`;
}

export function cartHasPrices(lines: CartLine[]): boolean {
  const products = lines.filter(line => line.catalogReference?.catalogItemId || !isDeliveryLine(line));
  return products.length > 0 && products.every(line => cartAmount(line) !== null);
}

type RefreshedItem = {
  customLineItem?: boolean;
  name?: { original?: string | null };
  pricing?: { priceUndetermined?: boolean; unitPrice?: { amount?: string | null } };
};

export async function createPricedCheckout<T>(
  fetchWithAuth: (url: string, init: RequestInit) => Promise<Response>,
  createCheckout: () => Promise<T>
): Promise<T | null> {
  // Refresh explicitly: a saved cart can still show yesterday's catalogue price.
  const response = await fetchWithAuth("https://www.wixapis.com/ecom/v2/carts/current/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("Could not refresh cart prices.");
  const { cart } = await response.json() as { cart?: { lineItems?: RefreshedItem[] } };
  if (!Array.isArray(cart?.lineItems)) throw new Error("Wix did not return cart items.");
  const products = cart.lineItems.filter(line =>
    !(line.customLineItem === true && isDeliveryLine({ productName: line.name }))
  );
  if (!products.length || products.some(line =>
    line.pricing?.priceUndetermined || positivePrice(line.pricing?.unitPrice?.amount) === null
  )) return null;
  return createCheckout();
}
