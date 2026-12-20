"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCartStore } from "@/hooks/useCartStore";
import { useWixClient } from "@/hooks/useWixClient";
import { media as wixMedia } from "@wix/sdk";
import { currentCart } from "@wix/ecom";
import DeliveryPicker from "@/components/DeliveryPicker";
import useDelivery from "@/hooks/useDelivery";
import useDeliveryFeeSync from "@/hooks/useDeliveryFeeSync";
import { DELIVERY_PREFIX, deliveryLineName, formatKes, goodsTotal, isDeliveryLine, isFreeDelivery, needsDeliveryArea } from "@/lib/delivery";
import { SITE_URL } from "@/lib/site";
import { cartDeliveryFeeSummary, cartHasPrices, cartLinePrice, cartMerchandiseSubtotal, cartQuoteHref, claimCheckoutAttempt, createPricedCheckout, deliveryFeeAmount, isCheckoutEnabled, QUOTE_CART_NOTICE, releaseCheckoutAttempt, shouldClearDeliveryFee } from "@/lib/purchasePrice";
import { DeliveryAreaRequiredError, DeliverySelectionError, loadDeliveryOptions } from "@/lib/deliveryClient";
import WhatsAppCheckout from "@/components/WhatsAppCheckout";

const CartPage = () => {
  const checkoutEnabled = isCheckoutEnabled();
  const wixClient = useWixClient();
  const { cart, isLoading, hasLoaded, error: cartError, removeItem, getCart, updateQuantity } = useCartStore();
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const delivery = useDelivery(true, checkoutEnabled);
  const { loaded: deliveryLoaded, enabled: deliveryEnabled, areas: deliveryAreas, updateAreas } = delivery;

  useEffect(() => {
    getCart(wixClient);
  }, [wixClient, getCart]);

  useEffect(() => {
    if (!deliveryLoaded) return;
    try {
      if (window.sessionStorage.getItem("mwaleo.delivery-area-choice-required") === "true") {
        window.sessionStorage.removeItem("mwaleo.delivery-area-choice-required");
        if (deliveryEnabled) updateAreas(deliveryAreas);
      }
    } catch {
      // A blocked session store should not stop cart checkout.
    }
  }, [deliveryLoaded, deliveryEnabled, deliveryAreas, updateAreas]);

  // The delivery fee is a line in the cart. It is shown as its own row, never as a product.
  const allLines = cart.lineItems ?? [];
  const pricedCart = cartHasPrices(allLines);
  const products = allLines.filter((item) => !isDeliveryLine(item));
  const quoteHref = cartQuoteHref(products);
  const quoteUsesWhatsApp = quoteHref !== "/contact";
  const quoteTarget = quoteUsesWhatsApp ? "_blank" : undefined;
  const quoteRel = quoteUsesWhatsApp ? "noopener noreferrer" : undefined;
  const quoteLabel = quoteUsesWhatsApp ? "Request a quote on WhatsApp" : "Contact us for a quote";
  const deliveryLines = allLines.filter(isDeliveryLine);
  const deliveryLine = deliveryLines[0];
  const deliveryFees = cartDeliveryFeeSummary(allLines);
  const reportedTotal = cart.subtotal?.amount == null ? null : Number(cart.subtotal.amount);
  const invalidReportedTotal = cart.subtotal?.amount != null
    && (reportedTotal === null || !Number.isFinite(reportedTotal) || (deliveryFees.amount !== null && reportedTotal < deliveryFees.amount));
  const reportedTotalLabel = reportedTotal === null || invalidReportedTotal ? null : formatKes(reportedTotal);
  const deliveryFee = deliveryLines.length === 1 ? deliveryFeeAmount(deliveryLine?.price?.amount) : null;
  const freeDelivery = isFreeDelivery(goodsTotal(products));
  const merchandiseSubtotal = cartMerchandiseSubtotal(allLines, cart.subtotal?.amount);
  const invalidDeliveryFee = deliveryFees.count > 1 || (deliveryFees.count > 0
    && (!deliveryFees.quantityValid || deliveryFees.amount === null || merchandiseSubtotal === null || invalidReportedTotal));
  const productsSubtotal = merchandiseSubtotal === null ? null : formatKes(merchandiseSubtotal);
  const quoteSubtotal = !pricedCart ? "Awaiting quote" : deliveryLine ? productsSubtotal ?? "Confirm with your quote" : cart.subtotal?.formattedAmount ?? productsSubtotal ?? "Confirm with your quote";
  const displayedSubtotal = checkoutEnabled
    ? !pricedCart ? "Awaiting quote" : delivery.loaded && delivery.enabled && invalidDeliveryFee ? "Confirm with your quote" : deliveryLine ? productsSubtotal ?? "Confirm with your quote" : cart.subtotal?.formattedAmount ?? productsSubtotal ?? "Confirm with your quote"
    : quoteSubtotal;

  // Free delivery starts from a set amount of goods, so the fee is priced again when the basket crosses that line.
  const reloadCart = useCallback(() => getCart(wixClient), [getCart, wixClient]);
  useDeliveryFeeSync(allLines, delivery, reloadCart, checkoutEnabled);

  // A delivery fee left behind after the last product is removed would charge for nothing, so it goes too.
  const { clear } = delivery;
  const strandedFee = shouldClearDeliveryFee(checkoutEnabled, Boolean(deliveryLine), products.length);
  const triedClearing = useRef(false);
  useEffect(() => {
    if (!strandedFee) {
      triedClearing.current = false;
    } else if (!triedClearing.current) {
      triedClearing.current = true; // once per stranded fee, so a failed removal cannot loop
      clear().then(() => getCart(wixClient));
    }
  }, [strandedFee, clear, getCart, wixClient]);

  const deliveryName = deliveryLine?.productName?.original;
  const retiredArea = delivery.enabled && deliveryLines.length === 1
    && !delivery.areas.some((area) => deliveryLineName(area) === deliveryName);
  const savedFeeTotal = merchandiseSubtotal !== null && deliveryFees.count === 1
    && deliveryFees.amount !== null && !invalidDeliveryFee
    ? formatKes(merchandiseSubtotal + deliveryFees.amount)
    : null;
  const calculatedTotal = merchandiseSubtotal !== null
    ? delivery.enabled && delivery.loaded && deliveryFees.count === 1 && !retiredArea && !invalidDeliveryFee
      ? deliveryFees.count === 1 && deliveryFees.amount !== null && !invalidDeliveryFee
        ? formatKes(merchandiseSubtotal + deliveryFees.amount)
        : null
      : !delivery.loaded ? savedFeeTotal ?? productsSubtotal
        : delivery.enabled && !delivery.unavailable ? null : productsSubtotal
    : null;
  const knownCartTotal = cart.subtotal?.formattedAmount ?? reportedTotalLabel ?? calculatedTotal;
  const displayedTotal = checkoutEnabled
    ? !pricedCart ? "Awaiting quote"
      : delivery.loaded && delivery.enabled && invalidDeliveryFee ? "Confirm with your quote"
      : delivery.loaded && ((delivery.enabled && retiredArea) || (!delivery.enabled && deliveryLine)) ? productsSubtotal ?? "Confirm with your quote"
          : delivery.loaded && delivery.enabled && !deliveryLine && !delivery.unavailable ? "Choose delivery area"
            : knownCartTotal ?? (deliveryLine ? "Confirm with your quote" : "Choose delivery area")
    : "Confirm with your quote";
  const areaRequired = checkoutEnabled && ((delivery.requiresAreaChoice && !delivery.unavailable) || (retiredArea && !delivery.unavailable) || needsDeliveryArea(delivery.enabled, allLines, delivery.unavailable));
  const holdCheckout = !delivery.loaded || delivery.refreshing || areaRequired;

  const handleRemove = async (itemId: string | undefined) => {
    if (!itemId || isLoading) return;
    setRemovingId(itemId);
    await removeItem(wixClient, itemId);
    setRemovingId(null);
  };

  const handleCheckout = async () => {
    if (!checkoutEnabled || delivery.refreshing || isCheckingOut) return;
    setCheckoutError(null);
    if (!pricedCart) {
      setCheckoutError(QUOTE_CART_NOTICE);
      return;
    }
    if (holdCheckout) {
      setCheckoutError(areaRequired ? "Choose a delivery area to continue." : "Delivery options are still loading.");
      return;
    }
    if (!claimCheckoutAttempt()) {
      setCheckoutError("Checkout is already being prepared. Please wait.");
      return;
    }
    setIsCheckingOut(true);
    try {
      const checkout = await createPricedCheckout(
        (url, init) => wixClient.fetchWithAuth(url, init),
        () => wixClient.currentCart.createCheckoutFromCurrentCart({ channelType: currentCart.ChannelType.WEB }),
        {
          loadOptions: () => loadDeliveryOptions(fetch, true),
          choose: delivery.choose,
          unavailable: delivery.unavailable,
          displayedFee: delivery.enabled && !retiredArea && !invalidDeliveryFee ? deliveryFee : null,
          remove: (ids) => wixClient.currentCart.removeLineItemsFromCurrentCart(ids),
        }
      );
      if (!checkout) {
        await getCart(wixClient);
        setCheckoutError(QUOTE_CART_NOTICE);
        return;
      }

      const { redirectSession } =
        await wixClient.redirects.createRedirectSession({
          ecomCheckout: { checkoutId: checkout.checkoutId },
          callbacks: { postFlowUrl: SITE_URL, thankYouPageUrl: `${SITE_URL}/success` },
        });
      if (redirectSession?.fullUrl) {
        window.location.href = redirectSession.fullUrl;
      }
    } catch (err) {
      if (err instanceof DeliveryAreaRequiredError) delivery.updateAreas(err.areas);
      else if (err instanceof DeliverySelectionError) await delivery.refresh();
      if (!(err instanceof DeliverySelectionError)) console.error(err);
      await getCart(wixClient);
      setCheckoutError(err instanceof DeliverySelectionError ? err.message : "Checkout failed. Please try again.");
    } finally {
      setIsCheckingOut(false);
      releaseCheckoutAttempt();
    }
  };

  if (!checkoutEnabled) {
    return (
      <WhatsAppCheckout
        lines={products}
        loading={isLoading || (hasLoaded === false && !cartError)}
        error={cartError}
        onRemove={handleRemove}
        onQuantityChange={(id, quantity) => updateQuantity(wixClient, id, quantity)}
        onRetry={() => getCart(wixClient)}
      />
    );
  }

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="px-4 md:px-8 lg:px-16 xl:px-32 2xl:px-64 py-10 min-h-[calc(100vh-180px)]">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse mb-8" />
        <div className="flex flex-col lg:flex-row gap-10">
          <div className="flex-1 flex flex-col gap-5">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex gap-4 p-4 border border-gray-100 rounded-xl">
                <div className="w-24 h-32 bg-gray-200 rounded-lg animate-pulse flex-shrink-0" />
                <div className="flex-1 flex flex-col gap-3 py-1">
                  <div className="h-5 bg-gray-200 rounded animate-pulse w-2/3" />
                  <div className="h-4 bg-gray-200 rounded animate-pulse w-1/4" />
                  <div className="h-4 bg-gray-200 rounded animate-pulse w-1/3 mt-auto" />
                </div>
              </div>
            ))}
          </div>
          <div className="lg:w-80">
            <div className="bg-gray-50 rounded-2xl p-6 flex flex-col gap-4">
              <div className="h-6 w-36 bg-gray-200 rounded animate-pulse" />
              <div className="h-4 bg-gray-200 rounded animate-pulse" />
              <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
              <div className="h-12 bg-gray-200 rounded-xl animate-pulse mt-2" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Empty state
  if (products.length === 0) {
    return (
      <div className="px-4 md:px-8 lg:px-16 xl:px-32 2xl:px-64 py-10 min-h-[calc(100vh-180px)] flex flex-col items-center justify-center gap-5">
        <svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
        </svg>
        <h1 className="text-xl font-semibold text-gray-600">Your cart is empty</h1>
        <p className="text-sm text-gray-600">Add some products and come back!</p>
        <Link href="/shop" className="bg-brand-navy text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-brand-gold hover:text-brand-navy transition-colors">
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <div className="px-4 md:px-8 lg:px-16 xl:px-32 2xl:px-64 py-10 min-h-[calc(100vh-180px)]">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3 mb-8 border-b pb-4">
        <h1 className="font-display text-3xl sm:text-4xl font-bold">Shopping Cart</h1>
        <Link href="/shop" className="whitespace-nowrap text-sm text-gray-500 hover:text-black transition-colors">
          <span className="sm:hidden">← Back</span>
          <span className="hidden sm:inline">← Continue Shopping</span>
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row gap-10">
        {/* Cart Items */}
        <div className="flex-1 flex flex-col gap-5">
          {products.map((item) => (
            <div key={item._id} className="flex gap-5 p-4 rounded-xl border border-gray-100 shadow-sm bg-white">
              {/* Product Image */}
              {item.image && (
                <div className="w-20 sm:w-24 flex-shrink-0">
                  <Image
                    src={wixMedia.getScaledToFillImageUrl(item.image, 100, 130, {})}
                    alt={item.productName?.original || "Product"}
                    width={100}
                    height={130}
                    className="h-auto w-full object-cover rounded-lg"
                  />
                </div>
              )}

              {/* Product Info */}
              <div className="flex flex-col justify-between flex-1 min-w-0">
                <div>
                  <h3 className="line-clamp-3 break-words font-semibold leading-snug text-gray-900">{item.productName?.original}</h3>
                  <p className="mt-1 whitespace-nowrap font-bold text-gray-900">
                    {cartLinePrice(item)}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">{item.availability?.status}</p>
                </div>

                <div className="flex items-center justify-between mt-4">
                  <span className="text-sm text-gray-500 bg-gray-50 px-3 py-1.5 rounded-lg">
                    Qty: <span className="font-medium text-gray-900">{item.quantity}</span>
                  </span>
                  <button
                    onClick={() => handleRemove(item._id || undefined)}
                    disabled={isLoading || removingId === item._id}
                    className="text-sm text-red-400 hover:text-red-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {removingId === item._id ? "Removing..." : "Remove"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <div className="lg:w-80 xl:w-96 flex-shrink-0">
          <div className="bg-gray-50 rounded-2xl p-6 lg:sticky lg:top-28">
            <h2 className="text-lg font-bold text-gray-900 mb-5">Order Summary</h2>

            <div className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>{checkoutEnabled && delivery.loaded && !delivery.enabled && deliveryLine ? "Products subtotal" : `Subtotal (${products.length} ${products.length === 1 ? "item" : "items"})`}</span>
                <span className="font-semibold text-gray-900">{displayedSubtotal}</span>
              </div>
              {checkoutEnabled && !delivery.loaded ? (
                <div className="flex justify-between text-gray-400 text-xs">
                  <span>Delivery</span>
                  <span>Checking delivery options</span>
                </div>
              ) : checkoutEnabled && !delivery.enabled && deliveryLine ? (
                <div className="flex justify-between text-gray-600">
                  <span>{deliveryLines.length === 1 ? "Saved delivery line" : "Saved delivery lines"}</span>
                  <span className="font-semibold text-gray-900">Will be removed before checkout</span>
                </div>
              ) : checkoutEnabled && delivery.enabled ? (
                <div className="flex justify-between text-gray-600">
                  <span>Delivery</span>
                  <span className="font-semibold text-gray-900">
                    {deliveryLine && !retiredArea && !invalidDeliveryFee && deliveryFee !== null
                      ? deliveryFee === 0 ? "Free" : deliveryLine.price?.formattedAmount ?? formatKes(deliveryFee)
                      : invalidDeliveryFee ? "Confirm delivery"
                        : freeDelivery ? "Free once you choose an area" : "Choose an area"}
                  </span>
                </div>
              ) : !checkoutEnabled ? (
                <div className="flex justify-between text-gray-600">
                  <span>Delivery</span>
                  <span className="font-semibold text-gray-900">Confirm with your quote</span>
                </div>
              ) : (
                <div className="flex justify-between text-gray-400 text-xs">
                  <span>Shipping</span>
                  <span>Calculated at checkout</span>
                </div>
              )}
              <div className="flex justify-between text-gray-400 text-xs">
                <span>VAT</span>
                <span>Included in listed prices</span>
              </div>
            </div>

            <div className="border-t border-gray-200 mt-4 pt-4 flex justify-between font-bold">
              <span>Total</span>
              <span>{displayedTotal}</span>
            </div>

            {delivery.enabled && checkoutEnabled && (
              <div className="mt-5">
                <DeliveryPicker
                  areas={delivery.areas}
                  selectedLabel={retiredArea || delivery.requiresAreaChoice ? null : deliveryName?.slice(DELIVERY_PREFIX.length) ?? null}
                  selectedPrice={!invalidDeliveryFee && deliveryFee !== null && Number.isFinite(deliveryFee) ? deliveryFee : null}
                  free={freeDelivery}
                  onChosen={async (area) => {
                    await delivery.choose(area);
                    setCheckoutError(null);
                    await getCart(wixClient);
                    // The shop said the fee was added. If it is not in the cart, do not leave the shopper stuck.
                    if (!(useCartStore.getState().cart.lineItems ?? []).some(isDeliveryLine)) {
                      delivery.markUnavailable();
                      throw new Error("We could not add the delivery fee online.");
                    }
                  }}
                />
              </div>
            )}

            {delivery.loaded && areaRequired && !(retiredArea && checkoutError) && (
              <p className="mt-3 text-xs text-gray-600">
                {retiredArea ? "Choose a current delivery area to continue." : "Choose a delivery area to continue."}
              </p>
            )}

            {checkoutEnabled && delivery.enabled && invalidDeliveryFee && !(checkoutError || !pricedCart) && (
              <p role="status" className="mt-3 text-xs text-gray-600">
                Delivery fee will be checked before checkout. <a className="underline" href={quoteHref} target={quoteTarget} rel={quoteRel}>{quoteLabel}.</a>
              </p>
            )}

            {checkoutEnabled && delivery.enabled && delivery.unavailable && !deliveryLine && (
              <p role="status" className="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-xs text-gray-700">
                We could not add the delivery fee online. You can continue to checkout, and we will confirm delivery with you on WhatsApp. <a className="underline" href={quoteHref} target={quoteTarget} rel={quoteRel}>{quoteLabel}.</a>
              </p>
            )}

            {checkoutEnabled && (checkoutError || !pricedCart) && (
              <p role="status" className="mt-3 text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">
                {checkoutError || QUOTE_CART_NOTICE} <a className="underline" href={quoteHref} target={quoteTarget} rel={quoteRel}>{quoteLabel}.</a>
              </p>
            )}

            {checkoutEnabled ? (
              <button
                onClick={handleCheckout}
                disabled={isLoading || isCheckingOut || holdCheckout || !pricedCart}
                className="w-full mt-5 bg-brand-navy text-white py-3.5 rounded-xl font-semibold text-sm hover:bg-brand-gold hover:text-brand-navy transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Proceed to Checkout
              </button>
            ) : (
              <a
                href={quoteHref}
                target={quoteTarget}
                rel={quoteRel}
                className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-navy px-4 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:bg-brand-gold hover:text-brand-navy"
              >
                {quoteLabel}
              </a>
            )}

            <Link href="/shop" className="block text-center mt-3 text-sm text-gray-500 hover:text-black transition-colors">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartPage;
