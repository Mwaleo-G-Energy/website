"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { media as wixMedia } from "@wix/sdk";
import type { currentCart } from "@wix/ecom";
import { BagIcon, ChevronLeftIcon, WhatsAppIcon } from "@/components/icons";
import { PHONE_URL } from "@/lib/contact";
import { formatKes, isDeliveryLine } from "@/lib/delivery";
import { cartHasPrices, cartLinePrice, cartMerchandiseSubtotal, cartOrderHref, cartOrderMessage, storefrontProductUrl, type CartOrderDetails } from "@/lib/purchasePrice";
import styles from "./WhatsAppCheckout.module.css";

type WhatsAppCheckoutProps = {
  lines: currentCart.LineItem[];
  loading: boolean;
  error?: string | null;
  onRemove: (id: string) => Promise<void>;
  onQuantityChange: (id: string, quantity: number) => Promise<void>;
  onRetry: () => Promise<void>;
};

const fulfilmentChoices = [
  { value: "discuss", label: "Decide on WhatsApp" },
  { value: "delivery", label: "Delivery" },
  { value: "collection", label: "Collection" },
] as const;

export default function WhatsAppCheckout({ lines, loading, error, onRemove, onQuantityChange, onRetry }: WhatsAppCheckoutProps) {
  const [details, setDetails] = useState<CartOrderDetails>({ fulfilment: "discuss", area: "", note: "" });
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const [handoff, setHandoff] = useState(false);
  const copyRef = useRef<HTMLTextAreaElement>(null);
  const products = lines.filter(line => !isDeliveryLine(line));
  const subtotal = cartHasPrices(products) ? cartMerchandiseSubtotal(products, undefined) : null;
  const href = cartOrderHref(products, details);
  const message = cartOrderMessage(products, details);
  const usesWhatsApp = href !== "/contact";
  const itemCount = products.reduce((count, item) => count + (item.quantity ?? 1), 0);

  useEffect(() => {
    setCopyState("idle");
    setHandoff(false);
  }, [message]);

  useEffect(() => {
    if (copyState === "manual") {
      copyRef.current?.focus();
      copyRef.current?.select();
    }
  }, [copyState]);

  const copyOrder = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  };

  return (
    <main className={styles.checkout}>
      <Link href="/shop" className={styles.backLink}><ChevronLeftIcon className={styles.backIcon} />Continue shopping</Link>
      <header className={styles.header}>
        <h1>{products.length === 0 && !loading && !error ? "Your cart is empty" : "Review your order"}</h1>
        <p>Choose your items, then continue on WhatsApp to confirm stock, delivery and payment.</p>
      </header>

      {error && (
        <div role="alert" className={styles.error}>
          <p>{error}</p>
          <button type="button" onClick={onRetry} disabled={loading}>Try again</button>
        </div>
      )}

      {products.length === 0 ? (
        loading ? (
          <div role="status" className={styles.loading} aria-live="polite">
            <span className={styles.skeleton} />
            <span className={styles.skeleton} />
            <p>Loading your cart…</p>
          </div>
        ) : !error ? (
          <section className={styles.empty} aria-labelledby="empty-cart-title">
            <BagIcon className={styles.emptyIcon} />
            <h2 id="empty-cart-title">Browse solar equipment</h2>
            <p>Add the equipment you need, then return here to arrange your order with Mwaleo.</p>
            <Link href="/shop" className={styles.primary}>Browse products</Link>
          </section>
        ) : null
      ) : (
        <div className={styles.layout}>
          <div className={styles.order}>
            <section aria-labelledby="order-items-title" aria-busy={loading}>
              <div className={styles.sectionHeading}>
                <h2 id="order-items-title">Your items <span>({itemCount})</span></h2>
                <span className={styles.priceNote}>Prices include VAT</span>
              </div>
              <ul className={styles.items}>
                {products.map((item, index) => {
                  const name = item.productName?.original || "Solar product";
                  const quantity = item.quantity ?? 1;
                  const page = storefrontProductUrl(item.url);
                  const available = item.availability?.quantityAvailable;
                  const atLimit = typeof available === "number" && available > 0 && quantity >= available;
                  const options = item.descriptionLines?.flatMap(line => {
                    const value = line.plainText?.original || line.colorInfo?.original;
                    return line.name?.original && value ? [`${line.name.original}: ${value}`] : [];
                  }) ?? [];
                  return (
                    <li key={item._id ?? index} className={styles.item}>
                      <div className={styles.productImage}>
                        {item.image ? (
                          <Image src={wixMedia.getScaledToFitImageUrl(item.image, 160, 160, {})} alt="" width={80} height={80} sizes="80px" />
                        ) : <BagIcon className={styles.placeholderIcon} />}
                      </div>
                      <div className={styles.productInfo}>
                        <h3>{page ? <Link href={page}>{name}</Link> : name}</h3>
                        {options.map(option => <p className={styles.options} key={option}>{option}</p>)}
                        <p className={styles.unitPrice}>{cartLinePrice(item)} <span>each</span></p>
                        {item.availability?.status && item.availability.status !== "AVAILABLE" && (
                          <p className={styles.options}>Confirm availability on WhatsApp.</p>
                        )}
                        <div className={styles.itemActions}>
                          <div className={styles.quantity} role="group" aria-label={`Quantity for ${name}`}>
                            <button type="button" aria-label={`Decrease quantity for ${name}`} disabled={loading || !item._id || quantity <= 1} onClick={() => item._id && onQuantityChange(item._id, quantity - 1)}>−</button>
                            <span aria-live="polite">{quantity}</span>
                            <button type="button" aria-label={`Increase quantity for ${name}`} disabled={loading || !item._id || atLimit || !Number.isSafeInteger(quantity + 1) || item.availability?.status === "NOT_AVAILABLE"} onClick={() => item._id && onQuantityChange(item._id, quantity + 1)}>+</button>
                          </div>
                          <button type="button" className={styles.remove} disabled={loading || !item._id} aria-label={`Remove ${name}`} onClick={() => item._id && onRemove(item._id)}>Remove</button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p role="status" className={styles.updateStatus}>{loading ? "Updating your cart…" : ""}</p>
            </section>

            <section className={styles.details} aria-labelledby="delivery-title">
              <h2 id="delivery-title">Delivery or collection</h2>
              <p>We’ll confirm the arrangements with you on WhatsApp.</p>
              <fieldset className={styles.fulfilment}>
                <legend className="sr-only">How would you like to receive your order?</legend>
                {fulfilmentChoices.map(choice => (
                  <label key={choice.value}>
                    <input type="radio" name="fulfilment" value={choice.value} checked={details.fulfilment === choice.value} onChange={() => setDetails(previous => ({ ...previous, fulfilment: choice.value }))} />
                    <span>{choice.label}</span>
                  </label>
                ))}
              </fieldset>
              {details.fulfilment === "delivery" && (
                <div className={styles.field}>
                  <label htmlFor="order-area">Town or area <span>(optional)</span></label>
                  <input id="order-area" autoComplete="address-level2" maxLength={120} value={details.area} onChange={event => setDetails(previous => ({ ...previous, area: event.target.value }))} placeholder="e.g. Westlands, Nairobi" />
                  <p>We’ll confirm the delivery cost before you pay.</p>
                </div>
              )}
              {details.fulfilment === "collection" && <p className={styles.collectionNote}>We’ll confirm the collection point and when your items are ready.</p>}
              <div className={styles.field}>
                <label htmlFor="order-note">Order note <span>(optional)</span></label>
                <textarea id="order-note" rows={3} maxLength={500} value={details.note} onChange={event => setDetails(previous => ({ ...previous, note: event.target.value }))} placeholder="Anything you’d like us to know about your order?" />
              </div>
            </section>
          </div>

          <aside className={styles.summary} aria-labelledby="order-summary-title">
            <h2 id="order-summary-title">Order summary</h2>
            <div className={styles.subtotal}>
              <span>Products subtotal</span>
              <strong>{subtotal === null ? "To be confirmed" : formatKes(subtotal)}</strong>
            </div>
            <p className={styles.summaryNote}>{subtotal === null ? "We’ll confirm prices for the items marked ‘Price on request’." : "VAT included."} Delivery costs are confirmed on WhatsApp.</p>
            <div className={styles.handoff}>
              <WhatsAppIcon className={styles.chatIcon} />
              <h3>Continue with Mwaleo</h3>
              <p>Your items and notes will be ready to send. We’ll confirm availability, the final total and how to pay.</p>
            </div>
            {loading ? (
              <button type="button" className={styles.primary} disabled>Updating your cart…</button>
            ) : (
              <a href={href} className={styles.primary} target={usesWhatsApp ? "_blank" : undefined} rel={usesWhatsApp ? "noopener noreferrer" : undefined} onClick={() => setHandoff(true)}>
                {usesWhatsApp ? "Continue on WhatsApp" : "Contact Mwaleo"}
                {usesWhatsApp && <span className="sr-only"> (opens in a new tab)</span>}
              </a>
            )}
            <p className={styles.sendNote}>Send the message in WhatsApp to start your order. Your cart stays saved here.</p>
            <button type="button" className={styles.copy} onClick={copyOrder} disabled={loading}>Copy order details</button>
            <p role="status" className={styles.copyStatus}>{copyState === "copied" ? "Order details copied." : handoff ? "Your message is ready. Send it in WhatsApp to continue." : ""}</p>
            {copyState === "manual" && (
              <div className={styles.field}>
                <label htmlFor="copy-order">Select and copy your order details</label>
                <textarea id="copy-order" ref={copyRef} readOnly rows={7} value={message} />
              </div>
            )}
            {PHONE_URL && <a href={PHONE_URL} className={styles.call}>Prefer a call? Call Mwaleo</a>}
          </aside>
        </div>
      )}
    </main>
  );
}
