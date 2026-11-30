import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ProductPage from "./page";

const { find, queryProductVariants } = vi.hoisted(() => ({ find: vi.fn(), queryProductVariants: vi.fn() }));
vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => ({
    products: { queryProducts: () => ({ eq: () => ({ find }) }), queryProductVariants },
  }),
}));
vi.mock("@/components/ProductImages", () => ({ default: () => null }));
vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://example.test/quote" }));
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useCartStore", () => ({ useCartStore: () => ({ isLoading: false }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const product = { _id: "p1", name: "Felicity Inverter", stock: { inStock: true } };
const render = async (data: Record<string, unknown>) => {
  find.mockResolvedValue({ items: [{ ...product, ...data }] });
  return renderToStaticMarkup(await ProductPage({ params: { slug: "inverter" } }));
};

describe("product page prices", () => {
  it.each([undefined, { price: 0 }, { price: 45000, discountedPrice: 0 }])(
    "offers a quote when the price data is %j",
    async (priceData) => {
      const html = await render({ priceData });
      expect(html).toContain("Price on request");
      expect(html).toContain("Get a WhatsApp quote");
      expect(html).not.toContain("Price%3A");
      expect(html).not.toContain("Add to Cart");
      expect(html).not.toContain('"offers"');
    },
  );

  it("keeps the payable price, compare-at price and add-to-cart action for a priced item", async () => {
    const html = await render({ priceData: { price: 48000, discountedPrice: 45000 } });
    expect(html).toContain("KES 48000");
    expect(html).toContain("KES 45000");
    expect(html).toContain("Add to Cart");
    expect(html).toContain('"price":45000');
  });

  it("does not advertise a managed variant with a missing price as a priced offer", async () => {
    const html = await render({
      priceData: { price: 48000 },
      manageVariants: true,
      productOptions: [{ name: "Voltage", choices: [{ description: "48V" }] }],
      variants: [{ _id: "v1", choices: { Voltage: "48V" }, stock: { inStock: true } }],
    });
    expect(html).toContain("Price on request");
    expect(html).not.toContain("Add to Cart");
    expect(html).not.toContain('"offers"');
  });

  it("loads managed variant prices when the product listing omits them", async () => {
    queryProductVariants.mockResolvedValue({
      variants: [{ _id: "v1", choices: { Voltage: "48V" }, variant: { priceData: { price: 48000 } } }],
    });
    const html = await render({
      priceData: { price: 48000 },
      manageVariants: true,
      productOptions: [{ name: "Voltage", choices: [{ description: "48V" }] }],
    });
    expect(queryProductVariants).toHaveBeenCalledWith("p1");
    expect(html).toContain("Choose options to see the price.");
  });
});
