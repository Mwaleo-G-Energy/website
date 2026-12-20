import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCartStore } from "@/hooks/useCartStore";

const line = (id: string, name: string) => ({ _id: id, productName: { original: name } });
const fee = { ...line("3", "Delivery: Gigiri, Limuru Road"), customLineItem: true };
const clientWith = (lineItems: unknown[]) =>
  ({ currentCart: { getCurrentCart: async () => ({ lineItems }) } }) as never;

beforeEach(() => useCartStore.setState({ cart: {} as never, counter: 0, isLoading: false, hasLoaded: false, error: null }));

describe("cart counter", () => {
  it("counts the products, not the delivery fee line", async () => {
    await useCartStore.getState().getCart(clientWith([line("1", "Inverter"), { ...line("2", "Delivery: Portable inverter"), catalogReference: { catalogItemId: "2" } }, fee]));
    expect(useCartStore.getState().counter).toBe(2);
  });

  it("is zero for a cart that holds only a delivery fee", async () => {
    await useCartStore.getState().getCart(clientWith([fee]));
    expect(useCartStore.getState().counter).toBe(0);
  });

  it("still counts every product when there is no delivery line", async () => {
    await useCartStore.getState().getCart(clientWith([line("1", "Inverter")]));
    expect(useCartStore.getState().counter).toBe(1);
  });
});

describe("cart recovery", () => {
  it("shows a load failure instead of treating it as an empty cart", async () => {
    await useCartStore.getState().getCart({ currentCart: { getCurrentCart: async () => { throw new Error("Offline"); } } } as never);
    expect(useCartStore.getState().hasLoaded).toBe(true);
    expect(useCartStore.getState().error).toContain("couldn't load");
    await useCartStore.getState().getCart(clientWith([line("p1", "Inverter")]));
    expect(useCartStore.getState().error).toBeNull();
    expect(useCartStore.getState().counter).toBe(1);
  });

  it.each([{ response: { status: 404 } }, { details: { applicationError: { code: 404 } } }])("treats a visitor with no Wix cart as an empty cart (%j)", async failure => {
    await useCartStore.getState().getCart({ currentCart: { getCurrentCart: async () => { throw failure; } } } as never);
    expect(useCartStore.getState().hasLoaded).toBe(true);
    expect(useCartStore.getState().error).toBeNull();
    expect(useCartStore.getState().counter).toBe(0);
  });

  it("reports an unsuccessful add so the product page can stay put", async () => {
    const result = await useCartStore.getState().addItem({ currentCart: { addToCurrentCart: async () => { throw new Error("Offline"); } } } as never, "p1", 1);
    expect(result).toBe(false);
    expect(useCartStore.getState().isLoading).toBe(false);
    expect(useCartStore.getState().error).toContain("couldn't add");
  });

  it("keeps the current cart and releases the busy state when removal fails", async () => {
    const cart = { lineItems: [line("p1", "Inverter")] } as never;
    useCartStore.setState({ cart });
    await useCartStore.getState().removeItem({ currentCart: { removeLineItemsFromCurrentCart: async () => { throw new Error("Offline"); } } } as never, "p1");
    expect(useCartStore.getState().cart).toBe(cart);
    expect(useCartStore.getState().isLoading).toBe(false);
    expect(useCartStore.getState().error).toContain("couldn't remove");
  });

  it("does not replace the cart when an update response omits it", async () => {
    const cart = { lineItems: [line("p1", "Inverter")] } as never;
    useCartStore.setState({ cart });
    await useCartStore.getState().updateQuantity({ currentCart: { updateCurrentCartLineItemQuantity: async () => ({}) } } as never, "p1", 2);
    expect(useCartStore.getState().cart).toBe(cart);
    expect(useCartStore.getState().isLoading).toBe(false);
    expect(useCartStore.getState().error).toContain("couldn't update");
  });
});

describe("cart quantity", () => {
  it("uses the line ID and stores the quantity returned by Wix", async () => {
    const updateCurrentCartLineItemQuantity = vi.fn(async () => ({ cart: { lineItems: [{ ...line("p1", "Inverter"), quantity: 3 }, fee] } }));
    await useCartStore.getState().updateQuantity({ currentCart: { updateCurrentCartLineItemQuantity } } as never, "p1", 3);
    expect(updateCurrentCartLineItemQuantity).toHaveBeenCalledWith([{ _id: "p1", quantity: 3 }]);
    expect(useCartStore.getState().cart.lineItems?.[0].quantity).toBe(3);
    expect(useCartStore.getState().counter).toBe(1);
    expect(useCartStore.getState().error).toBeNull();
  });

  it("shows the available quantity if Wix reduces the request to its remaining stock", async () => {
    await useCartStore.getState().updateQuantity({ currentCart: { updateCurrentCartLineItemQuantity: async () => ({ cart: { lineItems: [{ ...line("p1", "Inverter"), quantity: 2 }] } }) } } as never, "p1", 3);
    expect(useCartStore.getState().cart.lineItems?.[0].quantity).toBe(2);
    expect(useCartStore.getState().error).toContain("available quantity has changed");
  });

  it.each([0, -1, 1.5, NaN, Infinity])("does not send an invalid quantity %s", async quantity => {
    const update = vi.fn();
    await useCartStore.getState().updateQuantity({ currentCart: { updateCurrentCartLineItemQuantity: update } } as never, "p1", quantity);
    expect(update).not.toHaveBeenCalled();
  });

  it("prevents an older cart read from undoing a quantity update", async () => {
    let resolveRead: (cart: unknown) => void = () => {};
    const read = useCartStore.getState().getCart({ currentCart: { getCurrentCart: () => new Promise(resolve => { resolveRead = resolve; }) } } as never);
    await useCartStore.getState().updateQuantity({ currentCart: { updateCurrentCartLineItemQuantity: async () => ({ cart: { lineItems: [{ ...line("p1", "Inverter"), quantity: 2 }] } }) } } as never, "p1", 2);
    resolveRead({ lineItems: [{ ...line("p1", "Inverter"), quantity: 1 }] });
    await read;
    expect(useCartStore.getState().cart.lineItems?.[0].quantity).toBe(2);
  });

  it.each(["add", "remove", "quantity"] as const)("keeps the %s mutation busy and its result authoritative when another screen requests the cart", async operation => {
    const previous = { lineItems: [{ ...line("p1", "Inverter"), quantity: 2 }] };
    const next = { lineItems: operation === "remove" ? [] : [{ ...line("p1", "Inverter"), quantity: 3 }] };
    useCartStore.setState({ cart: previous, counter: 1, hasLoaded: true });
    let finishWrite: (response: { cart: typeof next }) => void = () => {};
    const write = () => new Promise(resolve => { finishWrite = resolve; });
    const getCurrentCart = vi.fn(async () => previous);
    const client = { currentCart: { getCurrentCart, addToCurrentCart: write, removeLineItemsFromCurrentCart: write, updateCurrentCartLineItemQuantity: write } } as never;
    const mutation = operation === "add" ? useCartStore.getState().addItem(client, "p1", 1)
      : operation === "remove" ? useCartStore.getState().removeItem(client, "p1")
        : useCartStore.getState().updateQuantity(client, "p1", 3);
    await useCartStore.getState().getCart(client);
    expect(useCartStore.getState().isLoading).toBe(true);
    expect(useCartStore.getState().cart).toBe(previous);
    expect(getCurrentCart).not.toHaveBeenCalled();
    finishWrite({ cart: next });
    await mutation;
    expect(useCartStore.getState().isLoading).toBe(false);
    expect(useCartStore.getState().cart).toBe(next);
    expect(useCartStore.getState().counter).toBe(operation === "remove" ? 0 : 1);
  });
});

it.each([
  undefined,
  { variantId: "v1" },
  { options: { Voltage: "48V" } },
])("passes the product's catalogue options %j to Wix", async (options) => {
  const addToCurrentCart = vi.fn(async () => ({ cart: {} }));
  const client = { currentCart: { addToCurrentCart } } as never;

  await useCartStore.getState().addItem(client, "p1", 2, options);

  expect(addToCurrentCart).toHaveBeenCalledWith({
    lineItems: [{
      catalogReference: {
        appId: "215238eb-22a5-4c36-9e7b-e7c08025e04e",
        catalogItemId: "p1",
        ...(options && { options }),
      },
      quantity: 2,
    }],
  });
});
