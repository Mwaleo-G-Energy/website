// Product listing for the live store, which runs Wix Stores Catalog V3.
// The older products query (Catalog V1) rejects the category and price filters on a V3 store,
// so listing goes through the V3 product search instead.
// Docs: https://dev.wix.com/docs/api-reference/business-solutions/stores/catalog-v3/products-v3/search-products

import { positivePrice, QUOTE_PRICE_LABEL } from "./purchasePrice";
import { roundBounds, type Bounds } from "@/lib/priceRange";
import { nameMatchesSearch } from "@/lib/modelSearch";

export const PRODUCTS_SEARCH_URL = "https://www.wixapis.com/stores/v3/products/search";

// One search call returns up to 100 products. The store has 48. Paging happens in memory,
// so a store with more than 100 matching products would need cursor paging added here.
const SEARCH_LIMIT = 100;
const DEFAULT_PAGE_SIZE = 20;

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

// Values from the page's query string. Next.js hands over an array when a key is repeated.
type QueryValue = string | string[] | number | undefined;

export type ProductListParams = {
  categoryId?: string;
  name?: QueryValue;
  type?: QueryValue;
  min?: QueryValue;
  max?: QueryValue;
  sort?: QueryValue;
  page?: QueryValue;
  limit?: number;
  // Keep only products that are on sale (see saleInfo).
  onSale?: boolean;
};

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  hoverImageUrl: string | null;
  priceLabel: string;
  // Set only when the product is on sale: the old price, and how much cheaper the new one is.
  compareAtLabel: string | null;
  discountPercent: number | null;
  stockStatus:
    | "in_stock"
    | "out_of_stock"
    | "partially_out_of_stock"
    | "preorder_available"
    | "some_preorder"
    | "in_stock_and_preorder"
    | "unknown";
};

export type ProductPage = {
  items: ProductCard[];
  page: number;
  hasPrev: boolean;
  hasNext: boolean;
};

type Condition = Record<string, unknown>;

export type SearchBody = {
  search: {
    filter?: { $and: Condition[] };
    sort?: { fieldName: string; order: "ASC" | "DESC" }[];
    cursorPaging: { limit: number };
  };
  fields: string[];
};

const PRICE_FIELD = "actualPriceRange.minValue.amount";

const SORT_FIELDS: Record<string, string> = {
  price: PRICE_FIELD,
  lastUpdated: "updatedDate",
  created: "createdDate",
  name: "name",
};

const PRODUCT_TYPES: Record<string, string> = {
  physical: "PHYSICAL",
  digital: "DIGITAL",
};

const has = (table: Record<string, string>, key: string) =>
  Object.prototype.hasOwnProperty.call(table, key);

// A repeated query key (?name=a&name=b) arrives as an array: use the first value.
const asText = (value: QueryValue): string | undefined => {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === "number") return String(first);
  return typeof first === "string" ? first : undefined;
};

// Accepts "1000", "1,000" and " 1000 "; anything else is not a price.
const asNumberString = (value: QueryValue): string | null => {
  const text = asText(value)?.replace(/[,\s]/g, "");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? String(n) : null;
};

export const buildSearchBody = (params: ProductListParams): SearchBody => {
  const conditions: Condition[] = [];

  if (params.categoryId) {
    conditions.push({
      "allCategoriesInfo.categories": {
        $matchItems: [{ id: { $eq: params.categoryId } }],
      },
    });
  }

  // The name search is not sent to Wix, which can only match the start of a name. listProducts applies it, so a model code
  // at the end of a long name is found too.

  const typeKey = asText(params.type)?.toLowerCase() ?? "";
  if (has(PRODUCT_TYPES, typeKey)) {
    conditions.push({ productType: { $eq: PRODUCT_TYPES[typeKey] } });
  }

  // For sales, only products that hold a compare-at price can qualify, so Wix does that first cut.
  if (params.onSale) conditions.push({ "compareAtPriceRange.minValue.amount": { $gt: "0" } });

  const min = asNumberString(params.min);
  if (min !== null) conditions.push({ [PRICE_FIELD]: { $gte: min } });

  const max = asNumberString(params.max);
  if (max !== null) conditions.push({ [PRICE_FIELD]: { $lte: max } });

  const body: SearchBody = {
    search: { cursorPaging: { limit: SEARCH_LIMIT } },
    fields: ["CURRENCY", "MEDIA_ITEMS_INFO"],
  };
  if (conditions.length > 0) body.search.filter = { $and: conditions };

  const [direction, field = ""] = (asText(params.sort) ?? "").split(" ");
  if (has(SORT_FIELDS, field) && (direction === "asc" || direction === "desc")) {
    body.search.sort = [
      { fieldName: SORT_FIELDS[field], order: direction === "asc" ? "ASC" : "DESC" },
    ];
  }

  return body;
};

// Whether a category has at least one product. When the store cannot answer, it says yes: a hiccup must never take a page out of search.
export const categoryHasProducts = async (fetchLike: FetchLike, categoryId: string): Promise<boolean> => {
  try {
    const body = buildSearchBody({ categoryId });
    body.search.cursorPaging.limit = 1;
    const response = await fetchLike(PRODUCTS_SEARCH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(json?.products)) return true;
    return json.products.length > 0;
  } catch {
    return true;
  }
};

// How many products each category has, from one request. The map is keyed by category id and has no entry for an empty category.
// Null when the store cannot answer, so a caller can show everything instead of hiding categories by mistake.
// True when at least one product is really on sale, so the deals page has something to show. Like categoryHasProducts, it says yes
// when the store cannot answer, so a hiccup never takes the page out of search.
export const hasDeals = async (fetchLike: FetchLike): Promise<boolean> => {
  try {
    return (await listProducts(fetchLike, { onSale: true, limit: 1 })).items.length > 0;
  } catch {
    return true;
  }
};

export const getCategoryCounts = async (fetchLike: FetchLike): Promise<Map<string, number> | null> => {
  try {
    const response = await fetchLike(PRODUCTS_SEARCH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        search: {
          aggregations: [{ name: "perCategory", type: "VALUE", fieldPath: "allCategoriesInfo.categories.id", value: {} }],
          cursorPaging: { limit: 0 },
        },
      }),
    });
    const json = await response.json().catch(() => ({}));
    const rows = json?.aggregationData?.results?.find((r: { name?: string }) => r?.name === "perCategory")?.values?.results;
    if (!response.ok || !Array.isArray(rows)) return null;
    return new Map(
      rows.flatMap((row: { value?: unknown; count?: unknown }) =>
        typeof row?.value === "string" && typeof row?.count === "number" ? [[row.value, row.count] as [string, number]] : []
      )
    );
  } catch {
    return null;
  }
};

export type WixProduct = {
  id: string;
  slug: string;
  name: string;
  actualPriceRange?: {
    minValue?: { amount?: string };
    maxValue?: { amount?: string };
  };
  compareAtPriceRange?: {
    minValue?: { amount?: string };
  };
  media?: {
    main?: { image?: { url?: string } };
    itemsInfo?: { items?: { image?: { url?: string } }[] };
  };
  inventory?: { availabilityStatus?: string; preorderAvailability?: string };
};

const stockStatus = (product: WixProduct): ProductCard["stockStatus"] => {
  const inventory = product.inventory;
  if (!inventory) return "unknown";
  switch (inventory.availabilityStatus) {
    case "IN_STOCK": return "in_stock";
    case "OUT_OF_STOCK":
      if (inventory.preorderAvailability === "ALL_VARIANTS") return "preorder_available";
      if (inventory.preorderAvailability === "SOME_VARIANTS") return "some_preorder";
      if (inventory.preorderAvailability === "NO_VARIANTS") return "out_of_stock";
      return "unknown";
    case "PARTIALLY_OUT_OF_STOCK":
      return inventory.preorderAvailability === "ALL_VARIANTS" || inventory.preorderAvailability === "SOME_VARIANTS"
        ? "in_stock_and_preorder"
        : "partially_out_of_stock";
    default: return "unknown";
  }
};

const formatKes = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

const priceLabel = (product: WixProduct): string => {
  const min = positivePrice(product.actualPriceRange?.minValue?.amount);
  if (min === null) return QUOTE_PRICE_LABEL;
  const max = positivePrice(product.actualPriceRange?.maxValue?.amount);
  const prefix = max !== null && max > min ? "From " : "";
  return `${prefix}KES ${formatKes(min)}`;
};

// A product is on sale when Wix holds a "compare at" price above the price a shopper pays.
// Only products with one price qualify: with several variants the old price may belong to a different
// variant than the cheapest one. A saving under 1% is not shown, and the percent never reaches 100.
const saleInfo = (product: WixProduct): { compareAtLabel: string | null; discountPercent: number | null } => {
  const none = { compareAtLabel: null, discountPercent: null };
  const price = positivePrice(product.actualPriceRange?.minValue?.amount);
  const top = positivePrice(product.actualPriceRange?.maxValue?.amount);
  const was = positivePrice(product.compareAtPriceRange?.minValue?.amount);
  if (price === null || was === null || was <= price) return none;
  if (top !== null && top !== price) return none;
  const percent = Math.min(99, Math.round((1 - price / was) * 100));
  if (percent < 1) return none;
  return { compareAtLabel: `KES ${formatKes(was)}`, discountPercent: percent };
};

export const toCard = (product: WixProduct): ProductCard => ({
  id: product.id,
  slug: product.slug,
  name: product.name,
  imageUrl: product.media?.main?.image?.url ?? null,
  hoverImageUrl: product.media?.itemsInfo?.items?.[1]?.image?.url ?? null,
  priceLabel: priceLabel(product),
  stockStatus: stockStatus(product),
  ...saleInfo(product),
});

// The cheapest and dearest price in the shop, rounded outward, for the price slider. Nothing when the shop cannot be read.
export const getPriceBounds = async (fetchLike: FetchLike): Promise<Bounds | null> => {
  try {
    const response = await fetchLike(PRODUCTS_SEARCH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ search: { cursorPaging: { limit: SEARCH_LIMIT } } }),
    });
    if (!response.ok) return null;
    const json = await response.json();
    if (!Array.isArray(json.products)) return null;
    const prices = (json.products as WixProduct[])
      .map((p) => positivePrice(p.actualPriceRange?.minValue?.amount))
      .filter((n): n is number => n !== null);
    if (prices.length === 0) return null;
    return roundBounds(Math.min(...prices), Math.max(...prices));
  } catch {
    return null;
  }
};

export const listProducts = async (
  fetchLike: FetchLike,
  params: ProductListParams
): Promise<ProductPage> => {
  const limit = params.limit && params.limit > 0 ? params.limit : DEFAULT_PAGE_SIZE;
  const page = Math.max(0, parseInt(asText(params.page) ?? "0", 10) || 0);

  const response = await fetchLike(PRODUCTS_SEARCH_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(buildSearchBody(params)),
  });
  const json = await response.json().catch(() => ({}));

  if (!response.ok) {
    const code = json?.details?.applicationError?.code ?? "no code";
    throw new Error(`Wix product search failed: ${response.status} ${code}: ${json?.message ?? "no message"}`);
  }

  // Wix returns "products": [] for an empty result, so a missing list means a bad response.
  if (!Array.isArray(json.products)) {
    throw new Error("Wix product search returned an unexpected response");
  }
  const found: WixProduct[] = json.products;
  const search = asText(params.name)?.trim() ?? "";
  const named = search ? found.filter((product) => nameMatchesSearch(product.name, search)) : found;
  const all = params.onSale ? named.filter((product) => saleInfo(product).discountPercent !== null) : named;
  const start = page * limit;
  return {
    items: all.slice(start, start + limit).map(toCard),
    page,
    hasPrev: page > 0,
    hasNext: start + limit < all.length,
  };
};
