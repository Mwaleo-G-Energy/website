import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let query = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("react-confetti", () => ({ default: () => <canvas data-confetti /> }));

import SuccessPage from "@/app/success/page";

const GUID = "6d1f4a52-3b7c-4e0a-9a43-1c2d3e4f5a6b";
const render = (search: string) => {
  query = search;
  return renderToStaticMarkup(<SuccessPage />);
};

describe("success page", () => {
  beforeEach(() => {
    query = "";
  });

  it("confirms the order and promises nothing about email when an order ID is present", () => {
    const html = render(`orderId=${GUID}`);
    expect(html).toContain("Order received");
    expect(html).toContain(`/orders/${GUID}`);
    expect(html).not.toMatch(/invoice|e-mail|email/i);
  });

  it("does not claim success when there is no order ID", () => {
    const html = render("");
    expect(html).not.toMatch(/Successful|Order received|invoice/i);
    expect(html).not.toContain("data-confetti");
    expect(html).toContain("We could not find an order");
  });

  it("does not claim success for an invalid order ID", () => {
    const html = render("orderId=..%2Fprofile");
    expect(html).not.toMatch(/Successful|Order received/i);
    expect(html).toContain("We could not find an order");
  });

  it("gives a way forward when there is no order: the shop and WhatsApp", () => {
    const html = render("");
    expect(html).toContain('href="/shop"');
    expect(html).toContain("wa.me/");
  });
});
