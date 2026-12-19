import { create } from "zustand";
import { currentCart } from "@wix/ecom";
import { WixClient } from "@/context/wixContext";
import { isDeliveryLine } from "@/lib/delivery";
import { STORES_APP_ID } from "@/lib/wixApps";

type ProductOptions = { variantId: string } | { options: Record<string, string> };

// The number shown on the cart badge: products only, not the delivery fee line.
const productCount = (cart?: Pick<currentCart.Cart, "lineItems"> | null) =>
  (cart?.lineItems ?? []).filter((item) => !isDeliveryLine(item)).length;

let cartVersion = 0;

type CartState = {
  cart: currentCart.Cart & { 
    subtotal?: { amount: string; formattedAmount: string };
    priceSummary?: { subtotal?: { amount: string; formattedAmount: string } };
  };
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  counter: number;
  getCart: (wixClient: WixClient) => Promise<void>;
  addItem: (
    wixClient: WixClient,
    productId: string,
    quantity: number,
    options?: ProductOptions
  ) => Promise<boolean>;
  removeItem: (wixClient: WixClient, itemId: string) => Promise<void>;
  updateQuantity: (wixClient: WixClient, itemId: string, quantity: number) => Promise<void>;
};

export const useCartStore = create<CartState>((set) => ({
  cart: {},
  isLoading: false,
  hasLoaded: false,
  error: null,
  counter: 0,
  getCart: async (wixClient) => {
    // A mutation returns the current cart; an overlapping read could return its old contents.
    if (useCartStore.getState().isLoading) return;
    const version = cartVersion;
    try {
      const cart = await wixClient.currentCart.getCurrentCart();
      if (version !== cartVersion) return;
      set({
        cart: cart ?? {},
        isLoading: false,
        counter: productCount(cart),
        hasLoaded: true,
        error: null,
      });
    } catch (err) {
      if (version !== cartVersion) return;
      const failure = err as { response?: { status?: number }; details?: { applicationError?: { code?: string | number } } } | null;
      if (failure?.response?.status === 404 || failure?.details?.applicationError?.code === 404 || failure?.details?.applicationError?.code === "404") {
        set({ cart: {} as CartState["cart"], counter: 0, isLoading: false, hasLoaded: true, error: null });
        return;
      }
      set({ isLoading: false, hasLoaded: true, error: "We couldn't load your cart. Please try again." });
    }
  },
  addItem: async (wixClient, productId, quantity, options) => {
    if (useCartStore.getState().isLoading) return false;
    cartVersion += 1;
    set({ isLoading: true, error: null });
    try {
      const response = await wixClient.currentCart.addToCurrentCart({
        lineItems: [
          {
            catalogReference: {
              appId: STORES_APP_ID,
              catalogItemId: productId,
              ...(options && { options }),
            },
            quantity: quantity,
          },
        ],
      });

      if (!response.cart) throw new Error("Cart was not returned after adding the item.");
      set({
        cart: response.cart,
        counter: productCount(response.cart),
        isLoading: false,
        hasLoaded: true,
        error: null,
      });
      return true;
    } catch (err) {
      set({ isLoading: false, error: "We couldn't add this item. Please try again." });
      return false;
    }
  },
  removeItem: async (wixClient, itemId) => {
    if (useCartStore.getState().isLoading) return;
    cartVersion += 1;
    set({ isLoading: true, error: null });
    try {
      const response = await wixClient.currentCart.removeLineItemsFromCurrentCart([itemId]);
      if (!response.cart) throw new Error("Cart was not returned after removing the item.");
      set({ cart: response.cart, counter: productCount(response.cart), isLoading: false, hasLoaded: true });
    } catch {
      set({ isLoading: false, error: "We couldn't remove this item. Please try again." });
    }
  },
  updateQuantity: async (wixClient, itemId, quantity) => {
    if (useCartStore.getState().isLoading || !Number.isSafeInteger(quantity) || quantity < 1) return;
    cartVersion += 1;
    set({ isLoading: true, error: null });
    try {
      const response = await wixClient.currentCart.updateCurrentCartLineItemQuantity([{ _id: itemId, quantity }]);
      if (!response.cart) throw new Error("Cart was not returned after updating the quantity.");
      const actual = response.cart.lineItems?.find(line => line._id === itemId)?.quantity;
      set({
        cart: response.cart,
        counter: productCount(response.cart),
        isLoading: false,
        hasLoaded: true,
        error: actual !== quantity ? "The available quantity has changed. Please review your order." : null,
      });
    } catch {
      set({ isLoading: false, error: "We couldn't update the quantity. Please try again." });
    }
  },
}));
