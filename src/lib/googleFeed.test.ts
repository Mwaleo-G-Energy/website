// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { googleFeed, googleFeedItem } from "./googleFeed";
import { productJsonLd } from "./seo";
import { productPresentation } from "./productPresentation";
import { SITE_NAME, SITE_URL } from "./site";

const photo = (url: string) => ({ image: { url } });
const product = {
  _id: "stable-id", slug: "inverter", name: "Felicity inverter", description: "<p>Solar backup.</p>",
  priceData: { price: 48000, discountedPrice: 45000 }, stock: { inStock: true },
  media: { items: [photo("https://static.wixstatic.com/media/inverter.png")] },
};
const parse = (xml: string) => {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  expect(document.querySelector("parsererror")).toBeNull();
  return document;
};
const field = (xml: string, name: string) => parse(xml).getElementsByTagNameNS("http://base.google.com/ns/1.0", name)[0]?.textContent;
const feed = (overrides = {}) => googleFeed([{ ...product, ...overrides }], []);

describe("Google product feed", () => {
  it("serves RSS 2.0 with the Google namespace and the site's own identity", () => {
    const doc = parse(feed());
    expect(doc.documentElement.getAttribute("version")).toBe("2.0");
    expect(doc.querySelector("channel > title")?.textContent).toBe(SITE_NAME);
    expect(doc.querySelector("channel > link")?.textContent).toBe(SITE_URL);
    expect(field(feed(), "id")).toBe("stable-id");
  });

  it("XML-escapes ampersands, less-than signs and both quotes without changing the name", () => {
    const name = `Felicity & Mwaleo < 6 kW "backup" 'new'`;
    const xml = feed({ name });
    expect(field(xml, "title")).toBe(name);
    expect(xml).toContain("&amp;");
    expect(xml).toContain("&lt;");
    expect(xml).toContain("&quot;");
    expect(xml).toContain("&apos;");
    expect(field(feed({ name: "A\u0000B\ud800C" }), "title")).toBe("ABC");
  });

  it("strips HTML and decodes entities in titles and descriptions, retaining the full description", () => {
    const description = `<p>Felicity&#39;s &amp; Mwaleo&#x27;s&nbsp;backup.</p><ul><li>Rated &lt; 6 kW</li></ul>${"More detail. ".repeat(40)}`;
    const xml = feed({ name: "<b>Battery &amp; inverter</b>", description });
    expect(field(xml, "title")).toBe("Battery & inverter");
    expect(field(xml, "description")).toBe(`Felicity's & Mwaleo's backup. Rated < 6 kW ${"More detail. ".repeat(40).trim()}`);
  });

  it("limits titles to 150 and descriptions to 5000 characters after decoding", () => {
    const xml = feed({ name: "a".repeat(151), description: "&amp;".repeat(5001) });
    expect(field(xml, "title")).toHaveLength(150);
    expect(field(xml, "description")).toBe("&".repeat(5000));
  });

  it("uses a sale price only when it is lower, keeping the regular price", () => {
    expect(field(feed(), "price")).toBe("48000.00 KES");
    expect(field(feed(), "sale_price")).toBe("45000.00 KES");
    for (const discountedPrice of [48000, 50000, undefined]) {
      const xml = feed({ priceData: { price: 48000, discountedPrice } });
      expect(field(xml, "sale_price")).toBeUndefined();
      expect(field(xml, "price")).toBe(`${discountedPrice ?? 48000}.00 KES`);
    }
  });

  it.each([
    { slug: "" }, { _id: "" }, { priceData: undefined }, { priceData: { price: 0 } },
    { priceData: { price: -1 } }, { priceData: { price: Number.NaN } },
    { priceData: { price: 48000, discountedPrice: 0 } }, { media: undefined },
    { media: { items: [photo("http://example.test/a.jpg")] } }, { visible: false },
  ])("skips an ineligible product: %j", overrides => {
    expect(googleFeedItem({ ...product, ...overrides })).toBeNull();
  });

  it("keeps out-of-stock items and agrees with product JSON-LD on URL, price, stock and brand", () => {
    const item = { ...product, brand: " Felicity Solar ", stock: { inStock: false } };
    const xml = googleFeed([item], []);
    const jsonLd = productJsonLd(productPresentation(item, item.slug)) as {
      url: string; offers: { price: number; availability: string }; brand: { name: string };
    };
    expect(field(xml, "link")).toBe(jsonLd.url);
    expect(field(xml, "sale_price")).toBe(`${jsonLd.offers.price.toFixed(2)} KES`);
    expect(field(xml, "availability")).toBe("out_of_stock");
    expect(jsonLd.offers.availability).toBe("https://schema.org/OutOfStock");
    expect(field(xml, "brand")).toBe(jsonLd.brand.name);
    expect(field(feed(), "brand")).toBe("Felicity Solar");
  });

  it("matches the simple page's quantity-based stock note even if Wix's flag is inconsistent", () => {
    expect(field(feed({ stock: { inStock: true, quantity: 0 } }), "availability")).toBe("out_of_stock");
    expect(field(feed({ stock: { inStock: false, quantity: 2 } }), "availability")).toBe("in_stock");
  });

  it("uses the JSON-LD image order and fallback, deduplicates and caps additional images at ten", () => {
    const urls = Array.from({ length: 15 }, (_, i) => `https://example.test/${i}.jpg?a=1&b=2`);
    const xml = feed({ media: { items: [photo(urls[0]), ...urls.map(photo)], mainMedia: photo("https://example.test/main.jpg") } });
    expect(field(xml, "image_link")).toBe(urls[0]);
    expect(parse(xml).getElementsByTagNameNS("http://base.google.com/ns/1.0", "additional_image_link")).toHaveLength(10);
    expect(field(feed({ media: { mainMedia: photo(urls[0]) } }), "image_link")).toBe(urls[0]);
  });

  it("uses actual Wix categories and never substitutes a SKU for an identifier", () => {
    const categories = [{ id: "all", name: "All Products", slug: "all-products" }, { id: "solar", name: "Power & solar", slug: "solar" }];
    const xml = googleFeed([{ ...product, collectionIds: ["all", "solar"], sku: "SKU-1" }], categories);
    expect(field(xml, "google_product_category")).toBe("127");
    expect(field(xml, "product_type")).toBe("Power & solar");
    expect(field(xml, "identifier_exists")).toBe("no");
    const identified = googleFeed([{ ...product, gtin: "1234567890123", mpn: "IVEM" }], []);
    expect(field(identified, "identifier_exists")).toBeUndefined();
    expect(field(identified, "gtin")).toBe("1234567890123");
    expect(field(identified, "mpn")).toBe("IVEM");
  });

  it("emits one item for an option range, at the opening price, with no per-variant group", () => {
    const item = { ...product, productOptions: [{ name: "Power" }], completeVariantPrices: true,
      variants: [
        { _id: "large", variant: { priceData: { price: 80000 } } },
        { _id: "small", variant: { priceData: { price: 50000, discountedPrice: 42000 } } },
      ],
    };
    const xml = googleFeed([item], []);
    expect(parse(xml).querySelectorAll("item")).toHaveLength(1);
    expect(field(xml, "price")).toBe("50000.00 KES");
    expect(field(xml, "sale_price")).toBe("42000.00 KES");
    expect(productPresentation(item, item.slug).priceRange?.low).toBe(42000);
    expect(field(xml, "item_group_id")).toBeUndefined();
  });

  it("never combines a sold-out option's price with an in-stock offer", () => {
    const item = { ...product, productOptions: [{ name: "Power" }], completeVariantPrices: true,
      variants: [
        { _id: "cheap", variant: { priceData: { price: 40000 } }, stock: { inStock: true, quantity: 0 } },
        { _id: "available", variant: { priceData: { price: 60000 } }, stock: { inStock: true } },
      ],
    };
    const xml = googleFeed([item], []);
    expect(field(xml, "price")).toBe("60000.00 KES");
    expect(field(xml, "availability")).toBe("in_stock");
    item.variants[1].stock.inStock = false;
    const soldOut = googleFeed([item], []);
    expect(field(soldOut, "price")).toBe("40000.00 KES");
    expect(field(soldOut, "availability")).toBe("out_of_stock");
  });
});
