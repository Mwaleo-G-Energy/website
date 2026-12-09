import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import CustomizeProducts from "./CustomizeProducts";

vi.mock("./Add", () => ({ default: () => null }));
const props = {
  productId: "p", managed: true, basePrice: 48000, openingPrice: 48000, openingInStock: true, priceVaries: false, stockNumber: 10,
  variants: [{ _id: "v", variant: { priceData: { price: 48000 } }, stock: { inStock: true }, choices: { Power: "6kW" } }],
  productOptions: [{ name: "Power", choices: [{ description: "6kW" }] }],
};

describe("opening option prices", () => {
  it("shows a price before the buyer chooses an option", () => {
    const html = renderToStaticMarkup(<CustomizeProducts {...props} />);
    expect(html).toContain("KES 48,000");
    expect(html).toContain("Choose options to see the price.");
    expect(html).toContain("In stock");
  });
  it("labels the starting price of a range", () => {
    expect(renderToStaticMarkup(<CustomizeProducts {...props} priceVaries />)).toContain("From KES 48,000");
  });
  it("does not invent a starting price when the prices could not be read", () => {
    expect(renderToStaticMarkup(<CustomizeProducts {...props} openingPrice={null} variants={[]} />)).not.toContain("KES 48,000");
  });
  it("shows when the product is out of stock before any selection", () => {
    expect(renderToStaticMarkup(<CustomizeProducts {...props} openingInStock={false} />)).toContain("Out of stock");
  });
});
