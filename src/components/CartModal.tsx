"use client";

import Image from "next/image";
import { useCartStore } from "@/hooks/useCartStore";
import { media as wixMedia } from "@wix/sdk";
import { useWixClient } from "@/hooks/useWixClient";
import { currentCart } from "@wix/ecom";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import useDelivery from "@/hooks/useDelivery";
import useDeliveryFeeSync from "@/hooks/useDeliveryFeeSync";
import { cartDeliveryFeeSummary, cartHasPrices, cartLinePrice, cartMerchandiseSubtotal, cartQuoteHref, claimCheckoutAttempt, createPricedCheckout, deliveryFeeAmount, isCheckoutEnabled, QUOTE_CART_NOTICE, releaseCheckoutAttempt } from "@/lib/purchasePrice";
import { deliveryLineName, formatKes, isDeliveryLine } from "@/lib/delivery";
import { DeliveryAreaRequiredError, DeliverySelectionError, loadDeliveryOptions } from "@/lib/deliveryClient";
import { SITE_URL } from "@/lib/site";

interface CartModalProps {
  onClose: () => void;
  checkoutEnabled?: boolean;
}

const CartModal = ({ onClose, checkoutEnabled = isCheckoutEnabled() }: CartModalProps) => {
  const wixClient = useWixClient();
  const { cart, isLoading, removeItem, getCart } = useCartStore();
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const router = useRouter();
  const delivery = useDelivery(true, checkoutEnabled);

  // The delivery fee is a line in the cart, shown on the cart page and not here as a product.
  const allLines = cart.lineItems ?? [];
  const pricedCart = cartHasPrices(allLines);
  const products = allLines.filter((item) => !isDeliveryLine(item));
  const quoteHref = cartQuoteHref(products);
  const quoteUsesWhatsApp = quoteHref !== "/contact";
  const quoteTarget = quoteUsesWhatsApp ? "_blank" : undefined;
  const quoteRel = quoteUsesWhatsApp ? "noopener noreferrer" : undefined;
  const quoteLabel = quoteUsesWhatsApp ? "WhatsApp quote" : "Contact for a quote";
  const deliveryLines = allLines.filter(isDeliveryLine);
  const fee = deliveryLines[0];
  const retiredArea = delivery.enabled && deliveryLines.length === 1
    && !(delivery.areas ?? []).some((area) => deliveryLineName(area) === fee?.productName?.original);
  const deliveryFees = cartDeliveryFeeSummary(allLines);
  const reportedTotal = cart.subtotal?.amount == null ? null : Number(cart.subtotal.amount);
  const invalidReportedTotal = cart.subtotal?.amount != null
    && (reportedTotal === null || !Number.isFinite(reportedTotal) || (deliveryFees.amount !== null && reportedTotal < deliveryFees.amount));
  const reportedTotalLabel = reportedTotal === null || invalidReportedTotal ? null : formatKes(reportedTotal);
  // Free delivery starts from a set amount of goods, so the fee is priced again when the basket crosses that line.
  const reloadCart = useCallback(() => getCart(wixClient), [getCart, wixClient]);
  useDeliveryFeeSync(allLines, delivery, reloadCart, checkoutEnabled);
  const feeAmount = deliveryLines.length === 1 ? deliveryFeeAmount(fee?.price?.amount) : null;
  const merchandiseSubtotal = cartMerchandiseSubtotal(allLines, cart.subtotal?.amount);
  const invalidDeliveryFee = deliveryFees.count > 1 || (deliveryFees.count > 0
    && (!deliveryFees.quantityValid || deliveryFees.amount === null || merchandiseSubtotal === null || invalidReportedTotal));
  const merchandiseSubtotalLabel = merchandiseSubtotal === null ? null : formatKes(merchandiseSubtotal);
  const savedFeeTotalLabel = merchandiseSubtotal !== null && deliveryFees.count === 1
    && deliveryFees.amount !== null && !invalidDeliveryFee
    ? formatKes(merchandiseSubtotal + deliveryFees.amount)
    : null;
  const subtotalLabel = !pricedCart
    ? "Awaiting quote"
    : (!checkoutEnabled || delivery.loaded) && deliveryFees.count > 0
      ? merchandiseSubtotalLabel ?? "Confirm with your quote"
      : cart.subtotal?.formattedAmount ?? reportedTotalLabel
        ?? (!delivery.loaded ? savedFeeTotalLabel : null)
        ?? merchandiseSubtotalLabel ?? "Confirm with your quote";
  const displayedFee = checkoutEnabled && delivery.enabled && feeAmount !== null
    && !retiredArea && !invalidDeliveryFee ? feeAmount : null;
  const calculatedTotal = merchandiseSubtotal !== null && displayedFee !== null
    ? formatKes(merchandiseSubtotal + displayedFee)
    : null;

  const handleCheckout = async () => {
    if (!checkoutEnabled || delivery.refreshing || isCheckingOut) return;
    setCheckoutError(null);
    if (!pricedCart) {
      setCheckoutError(QUOTE_CART_NOTICE);
      return;
    }
    if (!delivery.loaded) {
      setCheckoutError("Delivery options are still loading.");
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
          displayedFee,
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
      if (err instanceof DeliveryAreaRequiredError) {
        try {
          window.sessionStorage.setItem("mwaleo.delivery-area-choice-required", "true");
        } catch {
          // Checkout can still continue on the cart page if the session store is blocked.
        }
        onClose();
        // Remount the cart picker even when the shopper opened the pop-up from the cart page.
        window.location.assign("/cart");
        return;
      }
      if (err instanceof DeliverySelectionError) await delivery.refresh();
      if (!(err instanceof DeliverySelectionError)) console.error(err);
      await getCart(wixClient);
      setCheckoutError(err instanceof DeliverySelectionError ? err.message : "Something went wrong during checkout. Please try again.");
    } finally {
      setIsCheckingOut(false);
      releaseCheckoutAttempt();
    }
  };

  const handleViewCart = () => {
    router.push("/cart");
    onClose();
  };

  const handleRemoveItem = (itemId: string | undefined) => {
    if (!itemId || isLoading) return;
    removeItem(wixClient, itemId);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-10"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="w-80 sm:w-96 absolute p-5 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] bg-white top-14 right-0 flex flex-col gap-5 z-20">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Shopping Cart</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-md hover:bg-gray-100"
            aria-label="Close cart"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Empty state */}
        {products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3 text-gray-400">
            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <p className="text-sm font-medium">Your cart is empty</p>
            <button
              onClick={onClose}
              className="text-sm text-blue-500 hover:underline mt-1"
            >
              Continue shopping
            </button>
          </div>
        ) : (
          <>
            {/* Items list */}
            <div className="flex flex-col gap-5 max-h-72 overflow-y-auto pr-1">
              {products.map((item) => (
                <div className="flex gap-4" key={item._id}>
                  {item.image && (
                    <Image
                      src={wixMedia.getScaledToFillImageUrl(
                        item.image,
                        72,
                        96,
                        {}
                      )}
                      alt={item.productName?.original || "Product image"}
                      width={72}
                      height={96}
                      className="object-cover rounded-lg flex-shrink-0"
                    />
                  )}
                  <div className="flex flex-col justify-between w-full min-w-0">
                    {/* Top */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-medium text-gray-900 text-sm leading-snug truncate">
                          {item.productName?.original}
                        </h3>
                        <span className="text-sm font-semibold text-gray-900 whitespace-nowrap">
                          {cartLinePrice(item)}
                        </span>
                      </div>
                      {item.quantity && item.quantity > 1 && (
                        <p className="text-xs text-green-600 mt-0.5">
                          {item.quantity} × {cartLinePrice(item)}
                        </p>
                      )}
                      <div className="text-xs text-gray-400 mt-0.5">
                        {item.availability?.status}
                      </div>
                    </div>

                    {/* Bottom */}
                    <div className="flex justify-between items-center text-xs mt-2">
                      <span className="text-gray-400">Qty: {item.quantity}</span>
                      <button
                        className="text-red-400 hover:text-red-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={isLoading || !item._id}
                        onClick={() => handleRemoveItem(item._id || undefined)}
                        aria-label={`Remove ${item.productName?.original}`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 pt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between font-semibold text-gray-900">
                <span>Subtotal</span>
                <span>{pricedCart ? subtotalLabel ?? "KES 0.00" : "Awaiting quote"}</span>
              </div>
              {displayedFee !== null && pricedCart ? (
                <>
                  <div className="flex items-center justify-between text-sm text-gray-600">
                    <span>Delivery</span>
                    <span>{displayedFee === 0 ? "Free" : fee?.price?.formattedAmount ?? formatKes(displayedFee)}</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold text-gray-900">
                    <span>Total</span>
                    <span>{calculatedTotal ?? cart.subtotal?.formattedAmount ?? "See cart"}</span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-400">
                  {!checkoutEnabled ? "Confirm delivery details with your quote." : !delivery.loaded ? "Checking delivery options." : delivery.enabled && retiredArea && !delivery.unavailable ? "Choose a current delivery area on the cart page." : delivery.enabled && !retiredArea ? "Delivery fee is added on the cart page." : deliveryLines.length > 0 && !invalidDeliveryFee ? "Saved delivery fees will be removed before checkout." : "Shipping and taxes calculated at checkout."}
                </p>
              )}

              {/* Checkout error */}
              {checkoutEnabled && (checkoutError || !pricedCart) && (
                <p role="status" className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-md">
                  {checkoutError || QUOTE_CART_NOTICE} <a className="underline" href={quoteHref} target={quoteTarget} rel={quoteRel}>{quoteLabel}.</a>
                </p>
              )}
              {checkoutEnabled && delivery.enabled && invalidDeliveryFee && !(checkoutError || !pricedCart) && (
                <p role="status" className="text-xs text-gray-600">
                  Delivery fee will be checked before checkout. <a className="underline" href={quoteHref} target={quoteTarget} rel={quoteRel}>{quoteLabel}.</a>
                </p>
              )}
              {checkoutEnabled && delivery.loaded && !delivery.enabled && invalidDeliveryFee && (
                <p role="status" className="text-xs text-gray-600">
                  Saved delivery lines will be removed before checkout.
                </p>
              )}
              <div className="flex gap-3">
                <button
                  onClick={handleViewCart}
                  className="flex-1 rounded-lg py-2.5 px-4 text-sm font-medium ring-1 ring-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  View Cart
                </button>
                {checkoutEnabled ? (
                  <button
                    className="flex-1 rounded-lg py-2.5 px-4 text-sm font-medium bg-brand-navy text-white hover:bg-brand-gold hover:text-brand-navy transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isLoading || isCheckingOut || delivery.refreshing || !delivery.loaded || !pricedCart}
                    onClick={handleCheckout}
                  >
                    {isLoading ? "Loading..." : "Checkout"}
                  </button>
                ) : (
                  <a
                    href={quoteHref}
                    target={quoteTarget}
                    rel={quoteRel}
                    className="flex-1 rounded-lg bg-brand-navy px-4 py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-brand-gold hover:text-brand-navy"
                  >
                    {quoteLabel}
                  </a>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default CartModal;
