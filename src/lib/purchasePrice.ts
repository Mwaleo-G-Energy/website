import { deliveryLineName, formatKes, hasFreeCartV2Delivery, isCartV2DeliveryLine, isDeliveryLine, type CartV2DeliveryLine, type DeliveryArea } from "./delivery";
import { DeliveryAreaRequiredError, DeliverySelectionError, DeliveryUnavailableError, type DeliveryOptions } from "./deliveryClient";
import { whenFeeSyncIdle } from "./feeSync";
import { WHATSAPP_URL } from "./contact";
import { wellFormed } from "./whatsappOrder";
import { SITE_URL } from "./site";

export const QUOTE_PRICE_LABEL = "Price on request";
export const QUOTE_CART_NOTICE = "Remove items marked “Price on request” before checking out.";
export const checkoutEnabledFromSetting = (value: string | undefined): boolean => value?.trim().toLowerCase() === "true";
export const isCheckoutEnabled = (): boolean => checkoutEnabledFromSetting(process.env.NEXT_PUBLIC_MWALEO_CHECKOUT_ENABLED);

export const shouldClearDeliveryFee = (
  checkoutEnabled: boolean,
  hasDeliveryLine: boolean,
  productCount: number
): boolean => hasDeliveryLine && (!checkoutEnabled || productCount === 0);

export function deliveryFeeAmount(value: string | number | undefined | null): number | null {
  return moneyAmount(value);
}

// Wix gives each cart line the address of its own hosted product page
// (store.mwaleogreenenergy.co.ke/product-page/<slug>). Point the shopper's message at
// this site's page for the same product instead, and drop any other address.
export const storefrontProductUrl = (raw: string | null | undefined): string | null => {
  const value = raw?.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const wixSlug = url.pathname.match(/^(?:\/[^/]+)*\/product-page\/([^/]+)\/?$/)?.[1];
  if (wixSlug) return `${SITE_URL}/${wixSlug}`;
  return url.origin === new URL(SITE_URL).origin ? value : null;
};

export type CartEnquiryLine = {
  productName?: { original?: string | null };
  quantity?: number;
  url?: string | { url?: string | null };
  price?: { amount?: string | null; formattedAmount?: string | null };
  priceUndetermined?: boolean | null;
  customLineItem?: boolean;
  catalogReference?: { catalogItemId?: string | null };
  lineItemPrice?: { amount?: string | null };
  descriptionLines?: Array<{
    name?: { original?: string | null };
    plainText?: { original?: string | null };
    colorInfo?: { original?: string | null };
  }>;
};

const cartItemsMessage = (lines: CartEnquiryLine[]): string =>
  lines.filter(line => !isDeliveryLine(line)).map((line) => {
    const options = line.descriptionLines?.flatMap(description => {
      const name = description.name?.original?.trim();
      const value = description.plainText?.original?.trim() || description.colorInfo?.original?.trim();
      return name && value ? [`${name}: ${value}`] : [];
    }) ?? [];
    const details = options.length ? ` (${options.join(", ")})` : "";
    const amount = line.priceUndetermined ? null : positivePrice(line.price?.amount);
    const price = amount === null ? "Price on request" : line.price?.formattedAmount || formatKes(amount);
    const page = storefrontProductUrl(typeof line.url === "string" ? line.url : line.url?.url);
    return "- " + (line.productName?.original || "Solar product") + details + " (qty " + (line.quantity ?? 1) + "; " + price + ")" + (page ? "\n" + page : "");
  }).join("\n");

const messageHref = (
  message: string,
  whatsappUrl: string | null | undefined = WHATSAPP_URL
): string => {
  if (!whatsappUrl) return "/contact";
  try {
    const url = new URL(whatsappUrl);
    if (url.protocol !== "https:" || !["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(url.hostname)) return "/contact";
    url.searchParams.delete("text");
    const base = `${url.origin}${url.pathname}${url.search}`;
    return `${base}${url.search ? "&" : "?"}text=${encodeURIComponent(wellFormed(message))}${url.hash}`;
  } catch {
    return "/contact";
  }
};

export const cartQuoteHref = (lines: CartEnquiryLine[], whatsappUrl: string | null | undefined = WHATSAPP_URL): string =>
  messageHref(`Hello Mwaleo Green Energy, I would like a quote for these items:\n${cartItemsMessage(lines)}\nDelivery: To be confirmed`, whatsappUrl);

export type CartOrderDetails = { fulfilment: "discuss" | "delivery" | "collection"; area: string; note: string };

export const cartOrderMessage = (lines: CartEnquiryLine[], details: CartOrderDetails): string => {
  const products = lines.filter(line => !isDeliveryLine(line));
  const subtotal = cartHasPrices(products) ? cartMerchandiseSubtotal(products, undefined) : null;
  const area = details.area.trim().replace(/\s+/g, " ").slice(0, 120);
  const note = details.note.trim().slice(0, 500);
  return [
    "Hello Mwaleo Green Energy, I would like to order:",
    "",
    cartItemsMessage(products),
    "",
    `Products subtotal: ${subtotal === null ? "To be confirmed" : formatKes(subtotal) + " (VAT-inclusive)"}`,
    details.fulfilment === "delivery" ? `Delivery requested${area ? ` to: ${area}` : ": location to be confirmed"}`
      : details.fulfilment === "collection" ? "Collection requested: please confirm the collection point"
        : "Delivery or collection: to be discussed",
    ...(note ? ["", `Order note: ${note}`] : []),
    "",
    "Please confirm availability, the final total and how to pay.",
  ].join("\n");
};

export const cartOrderHref = (lines: CartEnquiryLine[], details: CartOrderDetails, whatsappUrl: string | null | undefined = WHATSAPP_URL): string =>
  messageHref(cartOrderMessage(lines, details), whatsappUrl);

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
  customLineItem?: boolean;
  catalogReference?: { catalogItemId?: string | null };
  price?: { amount?: string | null; formattedAmount?: string | null };
  lineItemPrice?: { amount?: string | null };
  priceUndetermined?: boolean | null;
  quantity?: number | null;
};

const cartAmount = (line: CartLine): number | null =>
  line.priceUndetermined ? null : positivePrice(line.price?.amount);

export function cartLinePrice(line: CartLine): string {
  const amount = cartAmount(line);
  return amount === null ? QUOTE_PRICE_LABEL : line.price?.formattedAmount || formatKes(amount);
}

/** A shopper-facing price with thousands separators, such as "KES 124,000", or the quote label when there is no price. */
export const priceLabel = (amount: number | null): string => (amount === null ? QUOTE_PRICE_LABEL : formatKes(amount));

export function cartHasPrices(lines: CartLine[]): boolean {
  const products = lines.filter(line => !isDeliveryLine(line));
  return products.length > 0 && products.every(line => cartAmount(line) !== null);
}

export function cartDeliveryFeeSummary(lines: CartLine[]): { count: number; amount: number | null; quantityValid: boolean } {
  const fees = lines.filter(isDeliveryLine);
  const amounts = fees.map(line => line.priceUndetermined ? null : moneyAmount(line.price?.amount));
  const quantities = fees.map(line => line.quantity);
  const quantityValid = quantities.every(quantity => quantity === 1);
  if (amounts.some(amount => amount === null) || quantities.some(quantity => !Number.isInteger(quantity) || (quantity ?? 0) < 1)) {
    return { count: fees.length, amount: null, quantityValid };
  }
  const amount = fees.reduce<number>((sum, line, index) => sum + (amounts[index] ?? 0) * (quantities[index] ?? 0), 0);
  return { count: fees.length, amount: Number.isFinite(amount) ? amount : null, quantityValid };
}

export function cartMerchandiseSubtotal(lines: CartLine[], subtotal: string | number | undefined | null): number | null {
  const total = moneyAmount(subtotal);
  const fees = cartDeliveryFeeSummary(lines);
  if (total !== null && fees.amount !== null && total >= fees.amount) return total - fees.amount;

  const products = lines.filter(line => !isDeliveryLine(line));
  if (products.length === 0) return null;
  const amounts = products.map(line => moneyAmount(line.lineItemPrice?.amount) ?? cartAmount(line));
  if (amounts.some(amount => amount === null)) return null;
  const quantities = products.map(line => line.quantity);
  if (quantities.some(quantity => !Number.isInteger(quantity) || (quantity ?? 0) < 1)) return null;
  const merchandise = products.reduce<number>((sum, line, index) => {
    const extended = moneyAmount(line.lineItemPrice?.amount);
    return sum + (extended ?? (amounts[index] ?? 0) * (line.quantity ?? 0));
  }, 0);
  return Number.isFinite(merchandise) ? merchandise : null;
}

type PricedCartItem = CartV2DeliveryLine & {
  id?: string;
  source?: { catalogReference?: { appId?: string; options?: Record<string, unknown> } };
  pricing?: {
    priceUndetermined?: boolean;
    unitPrice?: { amount?: string | null };
  };
  quantityInfo?: { requestedQuantity?: number; confirmedQuantity?: number };
};

type PricedCart = { id?: string; revision?: string; lineItems: PricedCartItem[] };

type CheckoutDelivery = {
  loadOptions: () => Promise<DeliveryOptions>;
  choose: (area: DeliveryArea) => Promise<void>;
  remove: (ids: string[]) => Promise<unknown>;
  unavailable: boolean;
  displayedFee?: number | null;
};

let checkoutAttemptInProgress = false;

export const claimCheckoutAttempt = (): boolean => {
  if (checkoutAttemptInProgress) return false;
  checkoutAttemptInProgress = true;
  return true;
};

export const releaseCheckoutAttempt = (): void => {
  checkoutAttemptInProgress = false;
};

function hasProductPrices(lines: PricedCartItem[]): boolean {
  const products = lines.filter(line => !isCartV2DeliveryLine(line));
  return products.length > 0 && products.every(line =>
    !line.pricing?.priceUndetermined && positivePrice(line.pricing?.unitPrice?.amount) !== null
  );
}

// Line order and the order of fields in catalogue options can differ between Wix responses.
function merchandiseSignature(lines: PricedCartItem[]): string {
  return lines.filter(line => !isCartV2DeliveryLine(line)).map(line => {
    const reference = line.source?.catalogReference;
    return JSON.stringify([
      line.id,
      line.name?.original,
      line.customLineItem === true,
      reference?.appId,
      reference?.catalogItemId,
      reference?.options,
      line.quantityInfo?.requestedQuantity,
      line.quantityInfo?.confirmedQuantity,
      moneyAmount(line.pricing?.unitPrice?.amount),
      moneyAmount(line.pricing?.totalPrice?.amount),
    ], (_key, value) => {
      if (value == null || typeof value !== "object" || Array.isArray(value)) return value;
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
    });
  }).sort().join("\n");
}

function cartDelivery(lines: PricedCartItem[], areas: DeliveryArea[] | undefined, required: boolean) {
  const fees = lines.filter(isCartV2DeliveryLine);
  if (fees.length > 1) {
    if (areas && required) throw new DeliveryAreaRequiredError("Choose a current delivery area before checking out.", areas);
    throw new Error("Delivery fee changed before checkout.");
  }
  const fee = fees[0];
  if (!fee) {
    if (required && areas) throw new DeliveryAreaRequiredError("Choose a delivery area before checking out.", areas);
    return null;
  }
  if (!areas) throw new Error("The delivery fee could not be cleared.");
  const area = areas.find(area => deliveryLineName(area) === fee.name?.original);
  if (!area) throw new DeliveryAreaRequiredError("Choose a current delivery area before checking out.", areas);
  const expected = hasFreeCartV2Delivery(lines) ? 0 : area.price;
  const charged = moneyAmount(fee.pricing?.unitPrice?.amount);
  const valid = !fee.pricing?.priceUndetermined && charged === expected
    && fee.quantityInfo?.requestedQuantity === 1 && fee.quantityInfo?.confirmedQuantity === 1;
  return { area, price: expected, charged, valid };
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
  const refreshedMerchandise = merchandiseSignature(refreshed.lineItems);

  const readSameCart = async () => {
    const cart = await readCart(currentCart, { method: "GET" });
    if (cart.id !== refreshed.id) throw new Error("Cart changed before checkout.");
    return cart;
  };

  const options = await delivery?.loadOptions();
  let areas = options?.enabled ? options.areas : undefined;
  const savedFees = refreshed.lineItems.filter(isCartV2DeliveryLine);
  if (delivery?.unavailable && savedFees.length > 0 && (savedFees.length > 1
    || !areas || savedFees.some(fee => !areas?.some(area => deliveryLineName(area) === fee.name?.original)))) areas = undefined;
  let required = Boolean(areas && !delivery?.unavailable);
  let fee = areas ? cartDelivery(refreshed.lineItems, areas, required) : null;
  const previousFee = delivery?.displayedFee === undefined ? fee?.charged : moneyAmount(delivery.displayedFee);
  let cart = refreshed;
  if (delivery && fee && !fee.valid) {
    try {
      await delivery.choose(fee.area);
    } catch (error) {
      if (!(error instanceof DeliveryUnavailableError)) throw error;
      areas = undefined;
      required = false;
    }
    // The delivery endpoint can change the cart even if it reports failure.
    cart = await readSameCart();
    if (!hasProductPrices(cart.lineItems)) return null;
    if (merchandiseSignature(cart.lineItems) !== refreshedMerchandise) throw new Error("Cart changed before checkout.");
    if (areas) {
      const updatedFee = cartDelivery(cart.lineItems, areas, false);
      if (!updatedFee?.valid || updatedFee.area.id !== fee.area.id) throw new Error("Delivery fee changed before checkout.");
      fee = updatedFee;
    }
  }
  if (!areas) {
    const fees = cart.lineItems.filter(isCartV2DeliveryLine);
    if (fees.length > 0) {
      const ids = fees.map(line => line.id).filter((id): id is string => Boolean(id));
      if (!delivery || ids.length !== fees.length) throw new Error("The delivery fee could not be cleared.");
      await delivery.remove(ids);
      cart = await readSameCart();
      if (!hasProductPrices(cart.lineItems)) return null;
      if (merchandiseSignature(cart.lineItems) !== refreshedMerchandise) throw new Error("Cart changed before checkout.");
    }
    if (!hasProductPrices(cart.lineItems)) return null;
    fee = cartDelivery(cart.lineItems, undefined, false);
  }

  if (fee && fee.price > (previousFee ?? 0)) {
    throw new DeliverySelectionError(`Delivery is now ${formatKes(fee.price)}. Review your new total before checking out.`);
  }

  const merchandise = merchandiseSignature(cart.lineItems);
  if (merchandise !== refreshedMerchandise) throw new Error("Cart changed before checkout.");
  const created = await createCheckout();
  // The buyer's cart and the hosted checkout are separate Wix records. The buyer can recheck the
  // cart around checkout creation, but Wix provides no atomic check-and-redirect for that snapshot.
  const latest = await readSameCart();
  if (!hasProductPrices(latest.lineItems)) return null;
  const latestFee = cartDelivery(latest.lineItems, areas, required);
  if (latestFee?.area.id !== fee?.area.id || latestFee?.price !== fee?.price || (latestFee && !latestFee.valid)) {
    throw new Error("Delivery fee changed before checkout.");
  }
  if (cart.revision !== latest.revision || merchandise !== merchandiseSignature(latest.lineItems)) {
    throw new Error("Cart changed before checkout.");
  }
  return created;
}
