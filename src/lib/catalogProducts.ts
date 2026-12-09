import type { products } from "@wix/stores";

type ProductPage = {
  items: products.Product[];
  hasNext: () => boolean;
  next: () => Promise<ProductPage>;
};
type ProductReader = {
  queryProducts: () => { limit: (limit: number) => { find: () => Promise<ProductPage> } };
};

// Shared by the sitemap and Merchant Center. The visitor query excludes hidden products.
// https://dev.wix.com/docs/rest/business-solutions/stores/catalog-v1/catalog/query-products
export async function* catalogProductPages(reader: ProductReader): AsyncGenerator<products.Product[]> {
  const seen = new Set<string>();
  let page = await reader.queryProducts().limit(100).find();
  while (true) {
    const products: products.Product[] = [];
    for (const product of page.items) {
      if (product.visible === false || !product.slug || seen.has(product.slug)) continue;
      seen.add(product.slug);
      products.push(product);
    }
    yield products;
    if (!page.hasNext()) return;
    if (page.items.length === 0) throw new Error("Wix returned an incomplete product page.");
    page = await page.next();
  }
}

// The feed requires a complete snapshot; callers must not publish a partial catalogue on failure.
export async function catalogProducts(reader: ProductReader): Promise<products.Product[]> {
  const products: products.Product[] = [];
  for await (const page of catalogProductPages(reader)) products.push(...page);
  return products;
}

type VariantReader = {
  queryProductVariants: (id: string, options: { paging: { limit: number; offset: number } }) => Promise<{
    variants?: products.Variant[];
    totalResults?: number;
    totalCount?: number;
  }>;
};

export type ProductDetails = products.Product & { completeVariantPrices?: boolean };

// A failed or partial read must propagate to the feed as a 503, never remove its option products.
// https://dev.wix.com/docs/rest/business-solutions/stores/catalog-v1/catalog/query-product-variants
export async function withProductVariants(reader: VariantReader, product: products.Product): Promise<ProductDetails> {
  if (!product._id || !product.productOptions?.length || product.manageVariants === false) {
    return { ...product, completeVariantPrices: false };
  }
  const limit = 100;
  const variants: products.Variant[] = [];
  const ids = new Set<string>();
  while (true) {
    const result = await reader.queryProductVariants(product._id, { paging: { limit, offset: variants.length } });
    const page = result.variants;
    const total = result.totalResults ?? result.totalCount;
    if (!Array.isArray(page)) throw new Error("Wix did not return product variants.");
    for (const variant of page) {
      if (!variant._id || ids.has(variant._id)) throw new Error("Wix returned an invalid variant page.");
      ids.add(variant._id);
      variants.push(variant);
    }
    if (total === undefined ? page.length < limit : variants.length === total) {
      return { ...product, variants, completeVariantPrices: true };
    }
    if (page.length === 0 || (total !== undefined && variants.length > total)) {
      throw new Error("Wix returned an incomplete variant list.");
    }
  }
}
