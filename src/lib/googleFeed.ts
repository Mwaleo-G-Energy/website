import type { ProductDetails } from "./catalogProducts";
import { openingPriceData, productPresentation } from "./productPresentation";
import { positivePrice, productPrice } from "./purchasePrice";
import { plainText, productJsonLd } from "./seo";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "./site";

// Hardware > Power & Electrical Supplies covers the shop's mixed electrical catalogue.
// https://www.google.com/basepages/producttype/taxonomy-with-ids.en-US.txt
export const GOOGLE_PRODUCT_CATEGORY = "127";
type FeedProduct = ProductDetails & { gtin?: string | null; mpn?: string | null };
type Category = { id: string; name: string; slug: string };

const escapeXml = (text: string): string => text
  .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const tag = (name: string, value: string) => `<g:${name}>${escapeXml(value)}</g:${name}>`;
const textWithin = (value: string, limit: number) => Array.from(plainText(value)).slice(0, limit).join("");
const httpsImage = (value: string): boolean => {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
};

export function googleFeedItem(product: FeedProduct, categories: Category[] = []): string | null {
  if (!product._id || !product.slug || product.visible === false) return null;
  const presentation = productPresentation(product, product.slug);
  const data = openingPriceData(product);
  const amount = productPrice(data);
  if (amount === null) return null;
  // Use the product page's canonical URL, description fallback, image ordering and brand.
  const jsonLd = productJsonLd(presentation) as {
    url: string; description: string; image?: string[]; brand: { name: string };
  };
  const images = Array.from(new Set(jsonLd.image?.filter(httpsImage) ?? [])).slice(0, 11);
  if (!images.length) return null;
  const regular = positivePrice(data?.price);
  const fullPrice = regular !== null && regular > amount ? regular : amount;
  const types = categories.filter(category => category.slug !== "all-products" && product.collectionIds?.includes(category.id));
  const gtin = product.gtin?.trim();
  const mpn = product.mpn?.trim();
  return `<item>${[
    tag("id", product._id),
    tag("title", textWithin(product.name ?? "", 150)),
    tag("description", textWithin(product.description || jsonLd.description, 5000) || textWithin(jsonLd.description, 5000)),
    tag("link", jsonLd.url),
    tag("image_link", images[0]),
    ...images.slice(1).map(url => tag("additional_image_link", url)),
    tag("price", `${fullPrice.toFixed(2)} KES`),
    ...(amount < fullPrice ? [tag("sale_price", `${amount.toFixed(2)} KES`)] : []),
    tag("availability", presentation.inStock ? "in_stock" : "out_of_stock"),
    tag("condition", "new"),
    tag("brand", jsonLd.brand.name),
    ...(gtin ? [tag("gtin", gtin)] : []),
    ...(mpn ? [tag("mpn", mpn)] : []),
    ...(!gtin && !mpn ? [tag("identifier_exists", "no")] : []),
    tag("google_product_category", GOOGLE_PRODUCT_CATEGORY),
    ...types.map(category => tag("product_type", plainText(category.name))),
  ].join("")}</item>`;
}

export function googleFeed(products: FeedProduct[], categories: Category[]): string {
  const items = products.map(product => googleFeedItem(product, categories)).filter((item): item is string => item !== null);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>${escapeXml(SITE_NAME)}</title><link>${escapeXml(SITE_URL)}</link><description>${escapeXml(SITE_DESCRIPTION)}</description>
${items.join("\n")}
</channel></rss>`;
}
