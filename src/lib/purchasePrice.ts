import { deliveryLineName, isDeliveryLine, isFreeDelivery, sumMoney, type DeliveryArea } from "./delivery";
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

type RefreshedItem = {
  customLineItem?: boolean;
  source?: { catalogReference?: CartLine["catalogReference"] };
  name?: { original?: string | null };
  pricing?: {
    priceUndetermined?: boolean;
    unitPrice?: { amount?: string | null };
    totalPrice?: { amount?: string | null };
  };
};

type CheckoutItem = CartLine & {
  customLineItem?: boolean;
  quantity?: number;
  totalPriceAfterTax?: { amount?: string | null };
  totalPriceBeforeTax?: { amount?: string | null };
};

type CheckoutDelivery = {
  areas: DeliveryArea[];
  choose: (area: DeliveryArea) => Promise<void>;
  unavailable: boolean;
};

function expectedDeliveryFee(area: DeliveryArea, amounts: (string | null | undefined)[]): number {
  if (amounts.some(amount => moneyAmount(amount) === null)) {
    throw new Error("Could not check the subtotal for delivery.");
  }
  return isFreeDelivery(sumMoney(amounts)) ? 0 : area.price;
}

export async function createPricedCheckout<T extends { checkoutId: string }>(
  fetchWithAuth: (url: string, init: RequestInit) => Promise<Response>,
  createCheckout: () => Promise<T>,
  delivery?: CheckoutDelivery
): Promise<T | null> {
  if (delivery) await whenFeeSyncIdle();
  // Refresh explicitly: a saved cart can still show yesterday's catalogue price.
  const response = await fetchWithAuth("https://www.wixapis.com/ecom/v2/carts/current/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("Could not refresh cart prices.");
  const { cart } = await response.json() as {
    cart?: { lineItems?: RefreshedItem[]; taxInfo?: { pricesIncludeTax?: boolean } };
  };
  if (!Array.isArray(cart?.lineItems)) throw new Error("Wix did not return cart items.");
  const isCartFee = (line: RefreshedItem) =>
    line.customLineItem === true && !line.source?.catalogReference?.catalogItemId && isDeliveryLine({ productName: line.name });
  const products = cart.lineItems.filter(line => !isCartFee(line));
  if (!products.length || products.some(line =>
    line.pricing?.priceUndetermined || positivePrice(line.pricing?.unitPrice?.amount) === null
  )) return null;

  if (delivery) {
    const fee = cart.lineItems.find(isCartFee);
    if (fee) {
      const area = delivery.areas.find(area => deliveryLineName(area) === fee.name?.original);
      if (!area) throw new Error("Choose a current delivery area before checking out.");
      const totalPrices = products.map(line => line.pricing?.totalPrice?.amount);
      if (moneyAmount(fee.pricing?.unitPrice?.amount) !== expectedDeliveryFee(area, totalPrices)) {
        await delivery.choose(area);
      }
    } else if (!delivery.unavailable) {
      throw new Error("Choose a delivery area before checking out.");
    }
  }

  const created = await createCheckout();
  // Creating a checkout can re-read a cart that changed after the refresh.
  const checkoutResponse = await fetchWithAuth(
    `https://www.wixapis.com/ecom/v1/checkouts/${encodeURIComponent(created.checkoutId)}`,
    { method: "GET" }
  );
  if (!checkoutResponse.ok) throw new Error("Could not check the checkout prices.");
  const { checkout } = await checkoutResponse.json() as { checkout?: { lineItems?: CheckoutItem[] } };
  if (!Array.isArray(checkout?.lineItems)) throw new Error("Wix did not return checkout items.");
  const isCheckoutFee = (line: CheckoutItem) =>
    line.customLineItem === true && !line.catalogReference?.catalogItemId && isDeliveryLine(line);
  const checkoutProducts = checkout.lineItems.filter(line => !isCheckoutFee(line));
  if (!checkoutProducts.length || checkoutProducts.some(line => cartAmount(line) === null)) return null;

  if (delivery) {
    const fees = checkout.lineItems.filter(isCheckoutFee);
    const fee = fees[0];
    if (fees.length > 1 || (!fee && !delivery.unavailable)) throw new Error("Delivery fee changed before checkout.");
    if (fee) {
      const area = delivery.areas.find(area => deliveryLineName(area) === fee.productName?.original);
      // Use the cart's tax basis and the totals that include checkout-wide discounts.
      const totalPrices = checkoutProducts.map(line => cart.taxInfo?.pricesIncludeTax
        ? line.totalPriceAfterTax?.amount
        : line.totalPriceBeforeTax?.amount);
      if (!area || fee.quantity !== 1 || moneyAmount(fee.price?.amount) !== expectedDeliveryFee(area, totalPrices)) {
        throw new Error("Delivery fee changed before checkout.");
      }
    }
  }
  return created;
}
