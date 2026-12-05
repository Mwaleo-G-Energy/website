// The list the product search works from: every visible product in the store, with the sizes and phase it is sold at.
// The facts come from what the shop already writes in Wix: the product name, its options and the Specifications list in its
// description. Nothing is guessed, so a product with no size in any of those places is still found by name, but not by size.
// Docs: https://dev.wix.com/docs/api-reference/business-solutions/stores/catalog-v3/products-v3/search-products

import { parseDescription } from "@/lib/productSpecs";
import { facetLabel, normalize, quantitiesIn, type Facet, type Kind, type Phase, type SearchProduct } from "@/lib/productSearch";
import { PRODUCTS_SEARCH_URL, toCard, type FetchLike, type WixProduct } from "@/lib/storeProducts";

export type IndexedWixProduct = WixProduct & {
  visible?: boolean;
  plainDescription?: string;
  allCategoriesInfo?: { categories?: { id?: string }[] };
  options?: { name?: string; choicesSettings?: { choices?: { name?: string }[] } }[];
};

// Which lines of the Specifications list give a product's own size. Other lines, such as the largest solar input an inverter
// accepts or a battery's working voltage range, describe limits rather than the size it is sold as, so they are not searched.
// A line about a range ("Battery voltage range", "Operating voltage") gives limits too, whatever else it says.
const LIMIT_LABEL = /\b(range|operating|max(imum)?|min(imum)?|peak|surge|pv|open.circuit)\b/i;
const SPEC_LABELS: Record<Kind, RegExp> = {
  power: /\b(rated|nominal)\b[^:]*\b(output|power)\b|^output power|^power$/i,
  energy: /energy|capacity/i,
  voltage: /\b(battery|nominal|system|rated)\b[^:]*\b(voltage|input)\b|^voltage$/i,
  charge: /capacity/i,
};

const KIND_ORDER: Kind[] = ["power", "energy", "voltage", "charge"];

const sameFacet = (a: Facet, b: Facet) => a.kind === b.kind && a.min === b.min && a.max === b.max;
const unique = (facets: Facet[]) => facets.filter((f, i) => facets.findIndex((g) => sameFacet(f, g)) === i);
const bare = ({ kind, min, max }: Facet): Facet => ({ kind, min, max });

const textOf = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ");

// Up to three sizes to show under the name: the ones in the name and options first, the specifications only for what they leave out.
const specsFor = (own: Facet[], fromSpecs: Facet[]): string[] =>
  KIND_ORDER.flatMap((kind) => {
    const pick = own.some((f) => f.kind === kind) ? own : fromSpecs;
    const facets = pick.filter((f) => f.kind === kind);
    if (facets.length === 0) return [];
    const min = Math.min(...facets.map((f) => f.min));
    const max = Math.max(...facets.map((f) => f.max));
    return [facetLabel({ kind, min, max })];
  }).slice(0, 3);

export const toSearchProduct = (product: IndexedWixProduct, categoryNames: Map<string, string>): SearchProduct => {
  const choices = (product.options ?? []).flatMap((o) => (o.choicesSettings?.choices ?? []).map((c) => c.name ?? ""));
  const parsed = product.plainDescription ? parseDescription(product.plainDescription) : null;
  const specRows = parsed?.specs ?? [];

  const own = unique([product.name, ...choices].flatMap((text) => quantitiesIn(text ?? "").map(bare)));
  const fromSpecs = unique(
    specRows.flatMap((row) => quantitiesIn(row.value).filter((q) => !LIMIT_LABEL.test(row.label) && SPEC_LABELS[q.kind].test(row.label)).map(bare))
  );

  const phaseText = normalize([product.name, ...choices, textOf(parsed?.introHtml ?? ""), ...specRows.map((r) => `${r.label} ${r.value}`)].join(" "));
  const phases: Phase[] = [
    ...(phaseText.includes("singlephase") ? (["single"] as const) : []),
    ...(phaseText.includes("threephase") ? (["three"] as const) : []),
  ];

  const categories = (product.allCategoriesInfo?.categories ?? [])
    .map((c) => (c.id ? categoryNames.get(c.id) : undefined))
    .filter((name): name is string => Boolean(name));

  return {
    ...toCard(product),
    // The search box shows one picture per product, so the second one is not sent.
    hoverImageUrl: null,
    categories: Array.from(new Set(categories)),
    phases,
    facets: unique([...own, ...fromSpecs]),
    specs: specsFor(own, fromSpecs),
  };
};

const PAGE_SIZE = 100;
// Enough for 1,000 products. The store has about 40, with about 110 more planned.
const MAX_PAGES = 10;

// Every visible product, page by page. Throws when the store does not answer, so a failure is never mistaken for an empty shop.
export const loadSearchProducts = async (fetchLike: FetchLike, categoryNames: Map<string, string>): Promise<SearchProduct[]> => {
  const fields = ["CURRENCY", "MEDIA_ITEMS_INFO", "PLAIN_DESCRIPTION", "ALL_CATEGORIES_INFO"];
  const products: IndexedWixProduct[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await fetchLike(PRODUCTS_SEARCH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ search: { cursorPaging: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) } }, fields }),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(json?.products)) {
      throw new Error(`Wix product search for the search index failed: ${response.status} ${json?.message ?? "no message"}`);
    }
    products.push(...json.products);
    cursor = json?.pagingMetadata?.cursors?.next ?? undefined;
    if (!cursor || json.products.length === 0) break;
  }
  return products.filter((p) => p.visible !== false && p.slug && p.name).map((p) => toSearchProduct(p, categoryNames));
};
