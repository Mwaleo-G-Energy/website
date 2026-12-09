import type { ProductDetails } from "./catalogProducts";
import type { SeoTag } from "./categoryPages";
import { productPrice } from "./purchasePrice";
import type { ProductSeo } from "./seo";

type Variant = NonNullable<ProductDetails["variants"]>[number];
const visibleVariants = (product: ProductDetails) => product.variants?.filter(item => item.variant?.visible !== false) ?? [];
// Match the choices enabled by the product selector, including tracked quantities.
const stockAvailable = (stock?: { quantity?: number | null; inStock?: boolean }) =>
  (stock?.quantity ?? (stock?.inStock ? 1 : 0)) > 0;
const variantInStock = (item: Variant) => stockAvailable(item.stock);
const offerVariants = (product: ProductDetails) => {
  const visible = visibleVariants(product);
  const available = visible.filter(variantInStock);
  return available.length ? available : visible;
};

// A range opens at its lowest available option price, or its lowest price when entirely sold out.
// Unknown option prices are never advertised.
export function openingPriceData(product: ProductDetails) {
  const data = product.priceData ?? product.price;
  if (!product.productOptions?.length || product.manageVariants === false) return data;
  const variants = visibleVariants(product);
  if (!product.completeVariantPrices || variants.length === 0 ||
      variants.some(item => !item._id || productPrice(item.variant?.priceData) === null)) return undefined;
  return offerVariants(product).reduce((lowest, item) =>
    productPrice(item.variant?.priceData)! < productPrice(lowest.variant?.priceData)! ? item : lowest
  ).variant?.priceData;
}

export function productPresentation(product: ProductDetails, slug: string): ProductSeo {
  const price = productPrice(openingPriceData(product));
  const managed = Boolean(product.productOptions?.length) && product.manageVariants !== false;
  const prices = managed && price !== null
    ? offerVariants(product).map(item => productPrice(item.variant?.priceData)!)
    : [];
  const high = prices.length ? Math.max(...prices) : price;
  const priceRange = price !== null && high !== null && high > price
    ? { low: price, high, count: prices.length } : null;
  return {
    name: product.name ?? "",
    slug,
    description: product.description,
    seoTags: product.seoData?.tags as SeoTag[] | undefined,
    imageUrl: product.media?.mainMedia?.image?.url ?? null,
    imageUrls: (product.media?.items ?? []).flatMap(item => item?.image?.url ? [item.image.url] : []),
    sku: product.sku,
    brand: product.brand,
    price: priceRange ? null : price,
    priceRange,
    inStock: managed && product.completeVariantPrices
      ? visibleVariants(product).some(variantInStock)
      : stockAvailable(product.stock),
  };
}
