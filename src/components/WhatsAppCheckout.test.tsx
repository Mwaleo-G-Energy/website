// @vitest-environment jsdom
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { currentCart } from "@wix/ecom";
import WhatsAppCheckout from "./WhatsAppCheckout";

vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://wa.me/254717338060", PHONE_URL: "tel:+254717338060" }));

const item: currentCart.LineItem = {
  _id: "inverter", productName: { original: "Felicity IVEM6048-II" }, quantity: 2,
  price: { amount: "48000", formattedAmount: "KES 48,000" },
  url: "https://www.mwaleogreenenergy.co.ke/felicity-ivem6048-ii",
  descriptionLines: [{ name: { original: "Battery voltage" }, plainText: { original: "48V" } }],
};
let root: Root;
let container: HTMLDivElement;
let props: Parameters<typeof WhatsAppCheckout>[0];
const render = async () => act(async () => root.render(<WhatsAppCheckout {...props} />));
const button = (label: string) => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(element => element.textContent === label)!;
const continueLink = () => container.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]');
const message = () => new URL(continueLink()!.href).searchParams.get("text")!;
const type = async (selector: string, value: string) => act(async () => {
  const element = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
  const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  props = { lines: [item], loading: false, onRemove: vi.fn(async () => {}), onQuantityChange: vi.fn(async () => {}), onRetry: vi.fn(async () => {}) };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  await render();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("WhatsApp checkout", () => {
  it("includes product choices, quantities, prices and a link in the order", () => {
    expect(message()).toContain("Battery voltage: 48V");
    expect(message()).toContain("qty 2; KES 48,000");
    expect(message()).toContain("Products subtotal: KES 96,000");
    expect(message()).toContain(item.url);
    expect(continueLink()?.target).toBe("_blank");
    expect(continueLink()?.rel).toContain("noopener");
    expect(container.querySelectorAll('input[required], textarea[required]')).toHaveLength(0);
  });

  it("puts optional delivery details and the order note in the handoff", async () => {
    await act(async () => container.querySelector<HTMLInputElement>('input[value="delivery"]')!.click());
    await type("#order-area", "Kilifi Town");
    await type("#order-note", "Please confirm panel compatibility & delivery.");
    expect(message()).toContain("Delivery requested to: Kilifi Town");
    expect(message()).toContain("Order note: Please confirm panel compatibility & delivery.");
    await act(async () => container.querySelector<HTMLInputElement>('input[value="collection"]')!.click());
    expect(message()).toContain("Collection requested: please confirm the collection point");
    expect(message()).not.toContain("Kilifi Town");
  });

  it("updates quantity and removal by line ID", async () => {
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Increase quantity for Felicity IVEM6048-II"]')!.click());
    expect(props.onQuantityChange).toHaveBeenCalledWith("inverter", 3);
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Remove Felicity IVEM6048-II"]')!.click());
    expect(props.onRemove).toHaveBeenCalledWith("inverter");
  });

  it("keeps entered notes while a quantity update is in flight and uses the new quantity afterwards", async () => {
    await type("#order-note", "Please call before delivery.");
    props = { ...props, loading: true };
    await render();
    expect(continueLink()).toBeNull();
    expect(container.querySelector<HTMLTextAreaElement>("#order-note")?.value).toBe("Please call before delivery.");
    props = { ...props, loading: false, lines: [{ ...item, quantity: 3 }] };
    await render();
    expect(message()).toContain("qty 3");
    expect(message()).toContain("Products subtotal: KES 144,000");
    expect(message()).toContain("Please call before delivery.");
  });

  it("respects the minimum quantity and the stock limit", async () => {
    props = { ...props, lines: [{ ...item, quantity: 1, availability: { quantityAvailable: 1 } }] };
    await render();
    expect(container.querySelector<HTMLButtonElement>('button[aria-label^="Decrease quantity"]')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('button[aria-label^="Increase quantity"]')?.disabled).toBe(true);
  });

  it("copies the same message the WhatsApp link carries", async () => {
    await type("#order-note", "A note for Mwaleo");
    const expected = message();
    await act(async () => button("Copy order details").click());
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expected);
    expect(container.textContent).toContain("Order details copied.");
  });

  it("offers selectable text if the clipboard is unavailable", async () => {
    vi.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error("Clipboard blocked"));
    await act(async () => button("Copy order details").click());
    const field = container.querySelector<HTMLTextAreaElement>("#copy-order");
    expect(field?.value).toBe(message());
    expect(document.activeElement).toBe(field);
    expect(field?.selectionStart).toBe(0);
    expect(field?.selectionEnd).toBe(field?.value.length);
    expect(container.textContent).not.toContain("Order details copied.");
  });

  it("keeps an incomplete price open for confirmation", async () => {
    props = { ...props, lines: [item, { ...item, _id: "battery", price: { amount: "0" } }] };
    await render();
    expect(message()).toContain("Products subtotal: To be confirmed");
    expect(message()).toContain("Price on request");
    expect(continueLink()).not.toBeNull();
  });

  it("provides retry for a cart error without presenting a false empty state", async () => {
    props = { ...props, lines: [], error: "We couldn't load your cart. Please try again." };
    await render();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("couldn't load");
    expect(container.textContent).not.toContain("Your cart is empty");
    expect(continueLink()).toBeNull();
    await act(async () => button("Try again").click());
    expect(props.onRetry).toHaveBeenCalled();
  });

  it("distinguishes initial loading from an empty basket", async () => {
    props = { ...props, lines: [], loading: true };
    await render();
    expect(container.textContent).toContain("Loading your cart");
    expect(container.textContent).not.toContain("Your cart is empty");
    props = { ...props, loading: false };
    await render();
    expect(container.querySelector("h1")?.textContent).toBe("Your cart is empty");
    expect(container.querySelector('a[href="/shop"]')).not.toBeNull();
  });
});
