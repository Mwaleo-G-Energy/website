import { deliveryLineName, hasFreeCartV2Delivery, isCartV2DeliveryLine, isDeliveryLine, type CartV2DeliveryLine, type DeliveryArea } from "./delivery";
import { whenFeeSyncIdle } from "./feeSync";

export const QUOTE_PRICE_LABEL = "Price on request";
export const QUOTE_CART_NOTICE = "Remove items marked “Price on request” before checking out.";

function moneyAmount(value: string | number | undefined | null): number | null {
  if (value == null) return null;
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function positivePrice(value: string | number | undefined | null): number | null {
  const amount = moneyAmount(value);
  return amount !== null && amount >= 0.01 ? amount : null;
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

type PricedCartItem = CartV2DeliveryLine & {
  pricing?: {
    priceUndetermined?: boolean;
    unitPrice?: { amount?: string | null };
  };
  quantityInfo?: { requestedQuantity?: number; confirmedQuantity?: number };
};

type PricedCart = { id?: string; lineItems: PricedCartItem[] };

type CheckoutDelivery = {
  areas: DeliveryArea[];
  choose: (area: DeliveryArea) => Promise<void>;
  unavailable: boolean;
};

function hasProductPrices(lines: PricedCartItem[]): boolean {
  const products = lines.filter(line => !isCartV2DeliveryLine(line));
  return products.length > 0 && products.every(line =>
    !line.pricing?.priceUndetermined && positivePrice(line.pricing?.unitPrice?.amount) !== null
  );
}

function cartDelivery(lines: PricedCartItem[], delivery?: CheckoutDelivery) {
  const fees = lines.filter(isCartV2DeliveryLine);
  if (fees.length > 1) throw new Error("Delivery fee changed before checkout.");
  const fee = fees[0];
  if (!fee) {
    if (delivery && !delivery.unavailable) throw new Error("Choose a delivery area before checking out.");
    return null;
  }
  const area = delivery?.areas.find(area => deliveryLineName(area) === fee.name?.original);
  if (!area) throw new Error("Choose a current delivery area before checking out.");
  const expected = hasFreeCartV2Delivery(lines) ? 0 : area.price;
  const valid = !fee.pricing?.priceUndetermined && moneyAmount(fee.pricing?.unitPrice?.amount) === expected
    && fee.quantityInfo?.requestedQuantity === 1 && fee.quantityInfo?.confirmedQuantity === 1;
  return { area, price: expected, valid };
}

export async function createPricedCheckout<T extends { checkoutId: string }>(
  fetchWithAuth: (url: string, init: RequestInit) => Promise<Response>,
  createCheckout: () => Promise<T>,
  delivery?: CheckoutDelivery
): Promise<T | null> {
  await whenFeeSyncIdle();
  const currentCart = "https://www.wixapis.com/ecom/v2/carts/current";
  const readCart = async (url: string, init: RequestInit): Promise<PricedCart> => {
    const response = await fetchWithAuth(url, { ...init, cache: "no-store" });
    if (!response.ok) throw new Error("Could not check cart prices.");
    const { cart } = await response.json() as { cart?: PricedCart };
    if (!Array.isArray(cart?.lineItems)) throw new Error("Wix did not return cart items.");
    return cart;
  };

  // Refresh explicitly: a saved cart can still show yesterday's catalogue price.
  const refreshed = await readCart(`${currentCart}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!hasProductPrices(refreshed.lineItems)) return null;
  let fee = cartDelivery(refreshed.lineItems, delivery);
  if (delivery && fee && !fee.valid) {
    await delivery.choose(fee.area);
    const updated = await readCart(currentCart, { method: "GET" });
    if (updated.id !== refreshed.id) throw new Error("Cart changed before checkout.");
    if (!hasProductPrices(updated.lineItems)) return null;
    const updatedFee = cartDelivery(updated.lineItems, delivery);
    if (!updatedFee?.valid || updatedFee.area.id !== fee.area.id) throw new Error("Delivery fee changed before checkout.");
    fee = updatedFee;
  }

  const created = await createCheckout();
  // Recheck the visitor's cart for changes during creation. Reading the checkout itself requires app permissions.
  const latest = await readCart(currentCart, { method: "GET" });
  if (latest.id !== refreshed.id) throw new Error("Cart changed before checkout.");
  if (!hasProductPrices(latest.lineItems)) return null;
  const latestFee = cartDelivery(latest.lineItems, delivery);
  if (latestFee?.area.id !== fee?.area.id || latestFee?.price !== fee?.price || (latestFee && !latestFee.valid)) {
    throw new Error("Delivery fee changed before checkout.");
  }
  return created;
}
