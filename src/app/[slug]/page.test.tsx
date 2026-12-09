import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProductPage from "./page";

const { find, queryProductVariants } = vi.hoisted(() => ({ find: vi.fn(), queryProductVariants: vi.fn() }));
vi.mock("@/lib/wixClientServer", () => ({
  wixClientServer: async () => ({
    products: { queryProducts: () => ({ eq: () => ({ find }) }), queryProductVariants },
  }),
}));
vi.mock("@/components/ProductImages", () => ({ default: () => null }));
vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://example.test/quote", PHONE_URL: "tel:+254717338060" }));
vi.mock("@/hooks/useWixClient", () => ({ useWixClient: () => ({}) }));
vi.mock("@/hooks/useCartStore", () => ({ useCartStore: () => ({ isLoading: false }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const product = { _id: "p1", name: "Felicity Inverter", stock: { inStock: true } };
const optionData = {
  priceData: { price: 48000 },
  manageVariants: true,
  productOptions: [{ name: "Voltage", choices: [{ description: "48V" }] }],
};
const variant = (id: string, price: number) => ({
  _id: id, choices: { Voltage: "48V" }, variant: { priceData: { price } }, stock: { inStock: true },
});
beforeEach(() => queryProductVariants.mockReset());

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
    expect(html).toContain("KES 48,000");
    expect(html).toContain("KES 45,000");
    expect(html).toContain("Add to Cart");
    expect(html).toContain('"price":45000');
  });

  it("does not advertise a managed variant with a missing price as a priced offer", async () => {
    queryProductVariants.mockResolvedValue({
      variants: [{ _id: "v1", choices: { Voltage: "48V" }, stock: { inStock: true } }],
    });
    const html = await render(optionData);
    expect(html).toContain("Price on request");
    expect(html).not.toContain("Add to Cart");
    expect(html).not.toContain('"offers"');
  });

  it("loads managed variant prices when the product listing omits them", async () => {
    queryProductVariants.mockResolvedValue({
      variants: [variant("v1", 48000)],
    });
    const html = await render(optionData);
    expect(queryProductVariants).toHaveBeenCalledWith("p1", { paging: { limit: 100, offset: 0 } });
    expect(html).toContain("Choose options to see the price.");
    expect(html).toContain('"price":48000');
    expect(html).toContain("KES 48,000");
  });

  it("gives search engines a price range when the options are priced differently", async () => {
    queryProductVariants.mockResolvedValue({ variants: [variant("v1", 48000), variant("v2", 62000), variant("v3", 55000)] });
    const html = await render(optionData);
    expect(html).toContain('"@type":"AggregateOffer"');
    expect(html).toContain('"lowPrice":48000');
    expect(html).toContain("From KES 48,000");
    expect(html).toContain('"highPrice":62000');
    expect(html).toContain('"offerCount":3');
    expect(html).toContain('"priceCurrency":"KES"');
    expect(html).not.toContain('"price":');
  });

  it("checks a later variant page before advertising a shared price", async () => {
    queryProductVariants
      .mockResolvedValueOnce({ variants: Array.from({ length: 100 }, (_, i) => variant(`v${i}`, 48000)), totalResults: 101 })
      .mockResolvedValueOnce({ variants: [variant("v100", 0)], totalResults: 101 });
    const html = await render({ ...optionData, variants: [variant("v0", 48000)] });
    expect(queryProductVariants).toHaveBeenNthCalledWith(2, "p1", { paging: { limit: 100, offset: 100 } });
    expect(html).toContain("Choose options to see the price.");
    expect(html).not.toContain('"offers"');
  });

  it("shows the available starting price when the cheaper option is sold out", async () => {
    queryProductVariants.mockResolvedValue({ variants: [
      { ...variant("cheap", 48000), stock: { inStock: true, quantity: 0 } }, variant("available", 62000),
    ] });
    const html = await render(optionData);
    expect(html).toContain("KES 62,000");
    expect(html).not.toContain("KES 48,000");
    expect(html).toContain('"price":62000');
    expect(html).toContain("In stock");
  });

  it("omits the priced offer when Wix stops before its reported variant count", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      queryProductVariants
        .mockResolvedValueOnce({ variants: [variant("v0", 48000)], totalCount: 2 })
        .mockResolvedValueOnce({ variants: [], totalCount: 2 });
      const html = await render({ ...optionData, variants: [variant("v0", 48000)] });
      expect(queryProductVariants).toHaveBeenNthCalledWith(2, "p1", { paging: { limit: 100, offset: 1 } });
      expect(html).not.toContain('"offers"');
    } finally {
      errorLog.mockRestore();
    }
  });
});

describe("product page way back", () => {
  it("has a way back to the shop above the breadcrumb, which works without scripts", async () => {
    const html = await render({ priceData: { price: 48000 } });
    const back = html.indexOf("Back to shop");
    expect(back).toBeGreaterThan(-1);
    expect(back).toBeLessThan(html.indexOf("Shop</a>"));
    expect(html).toMatch(/<a [^>]*href="\/shop"[^>]*>[^<]*<svg/);
  });
});

