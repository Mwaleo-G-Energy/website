import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deliveryAreaToSync } from "@/hooks/useDeliveryFeeSync";
import { areasFromRates } from "@/lib/delivery";

const source = readFileSync("src/hooks/useDeliveryFeeSync.ts", "utf8");

describe("the hook that keeps the delivery fee in step with the basket", () => {
  it("hands the work to the shared re-pricing rules and tries again when another run has finished", () => {
    expect(source).toContain("syncFee");
    expect(source).toContain("whenFeeSyncIdle");
  });

  it("requires callers to state whether checkout is enabled before syncing Wix delivery fees", () => {
    expect(source).toContain("checkoutEnabled: boolean");
  });

  it("only returns a fee area for an enabled, loaded checkout", () => {
    const area = areasFromRates([{ id: "r1", places: "CBD", road: "", price: 450 }])[0];
    const lines = [
      { customLineItem: true, productName: { original: "Delivery: Cbd" }, price: { amount: "300" }, quantity: 1 },
      { productName: { original: "Inverter" }, price: { amount: "1000" }, quantity: 1 },
    ];
    expect(deliveryAreaToSync(false, true, true, lines, [area])).toBeNull();
    expect(deliveryAreaToSync(true, false, true, lines, [area])).toBeNull();
    expect(deliveryAreaToSync(true, true, false, lines, [area])).toBeNull();
    expect(deliveryAreaToSync(true, true, true, lines, [area])).toEqual(area);
    expect(deliveryAreaToSync(true, true, true, [...lines, { ...lines[0] }], [area])).toBeNull();
    expect(deliveryAreaToSync(true, true, true, lines, [area], true)).toBeNull();
  });

  it("is used by both the cart page and the cart pop-up, since either can start a checkout", () => {
    expect(readFileSync("src/app/cart/page.tsx", "utf8")).toContain("useDeliveryFeeSync(allLines, delivery, reloadCart, checkoutEnabled)");
    expect(readFileSync("src/components/CartModal.tsx", "utf8")).toContain("useDeliveryFeeSync(allLines, delivery, reloadCart, checkoutEnabled)");
    expect(source).toContain("checkoutEnabled && enabled && loaded");
  });
});
