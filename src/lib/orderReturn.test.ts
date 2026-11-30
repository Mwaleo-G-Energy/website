import { describe, expect, it } from "vitest";
import { orderIdFromReturn, orderPath } from "@/lib/orderReturn";

const GUID = "6d1f4a52-3b7c-4e0a-9a43-1c2d3e4f5a6b";

describe("orderIdFromReturn", () => {
  it("accepts the order ID Wix sends back", () => {
    expect(orderIdFromReturn(GUID)).toBe(GUID);
  });

  it("trims surrounding spaces", () => {
    expect(orderIdFromReturn(`  ${GUID} `)).toBe(GUID);
  });

  it("treats a missing or empty ID as no order", () => {
    expect(orderIdFromReturn(null)).toBeNull();
    expect(orderIdFromReturn(undefined)).toBeNull();
    expect(orderIdFromReturn("")).toBeNull();
    expect(orderIdFromReturn("   ")).toBeNull();
  });

  it("rejects values that could change the page the buyer is sent to", () => {
    for (const bad of ["../profile", "a/b", "abc?x=1", "abc#frag", "https://evil.example", "a b", "<script>", "%2e%2e"]) {
      expect(orderIdFromReturn(bad)).toBeNull();
    }
  });

  it("rejects values too short or too long to be an order ID", () => {
    expect(orderIdFromReturn("abc")).toBeNull();
    expect(orderIdFromReturn("a".repeat(65))).toBeNull();
  });
});

describe("orderPath", () => {
  it("builds the order page address", () => {
    expect(orderPath(GUID)).toBe(`/orders/${GUID}`);
  });
});
