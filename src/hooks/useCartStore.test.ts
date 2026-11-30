import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCartStore } from "@/hooks/useCartStore";

const line = (id: string, name: string) => ({ _id: id, productName: { original: name } });
const fee = { ...line("3", "Delivery: Gigiri, Limuru Road"), customLineItem: true };
const clientWith = (lineItems: unknown[]) =>
  ({ currentCart: { getCurrentCart: async () => ({ lineItems }) } }) as never;

beforeEach(() => useCartStore.setState({ cart: {} as never, counter: 0, isLoading: false }));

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
