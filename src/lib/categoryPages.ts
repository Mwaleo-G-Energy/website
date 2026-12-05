import type { FetchLike } from "@/lib/storeProducts";

// A category of the store as a page of its own: /shop/<slug>, with the title and description the shop wrote for it in Wix.
// The categories come from the store's category tree, which carries the SEO title and description that the older category call leaves out.
// Docs: https://dev.wix.com/docs/api-reference/business-solutions/stores/catalog-v3/categories/query-categories
export const CATEGORIES_QUERY_URL = "https://www.wixapis.com/categories/v1/categories/query";

// The store's own "All Products" category is the whole shop, which has its own plain address.
export const ALL_PRODUCTS_SLUG = "all-products";

export type CategoryPage = {
  id: string;
  name: string;
  slug: string;
  description: string;
  seoTitle: string | null;
  seoDescription: string | null;
};

// The shop's categories, in the order they are shown. Each name and line is the shop's own wording when the store has none written.
// A category appears only once the store has it, and (on the shop pages) once it has products.
export const LAUNCH_CATEGORIES = [
  { slug: "off-grid-inverters", name: "Off-grid inverters", description: "Inverter chargers for solar and backup power." },
  { slug: "hybrid-inverters", name: "Hybrid inverters", description: "Hybrid inverters for solar systems with battery storage." },
  { slug: "lithium-batteries", name: "Lithium batteries", description: "Battery storage for compatible solar systems." },
  { slug: "gel-batteries", name: "Gel batteries", description: "Deep-cycle gel batteries for solar backup." },
  { slug: "solar-panels", name: "Solar panels", description: "Solar modules for home and business power systems." },
  { slug: "solar-kits", name: "Solar kits", description: "Matched equipment for a complete off-grid system." },
  { slug: "combiner-boxes", name: "Combiner boxes", description: "Combiner boxes for solar panel and battery connections." },
] as const;

// True when `slug` is the launch category's own address, or the numbered one Wix gives it when the plain address was taken.
const isAddressOf = (slug: string, launchSlug: string): boolean =>
  slug === launchSlug || (slug.startsWith(`${launchSlug}-`) && /^\d+$/.test(slug.slice(launchSlug.length + 1)));

// Wix adds "-1" to a category address when the plain one was already used, so the store's "Off-grid inverters" can live at
// /shop/off-grid-inverters-1. This is the address the store really uses for a launch category: the plain one if it exists,
// otherwise the same address with a number added. Null when the store has no such category yet.
export const storeSlugFor = (categories: CategoryPage[], slug: string): string | null => {
  if (categories.some((c) => c.slug === slug)) return slug;
  return categories.find((c) => isAddressOf(c.slug, slug))?.slug ?? null;
};

// The place of a store category in the shop's order: the launch categories first, in their order, then every other category.
const launchRank = (slug: string): number => {
  const rank = LAUNCH_CATEGORIES.findIndex((item) => isAddressOf(slug, item.slug));
  return rank === -1 ? LAUNCH_CATEGORIES.length : rank;
};

// Puts the launch categories first, in the shop's order. The rest keep the order the store sent them in.
export const inLaunchOrder = <T extends { slug?: string | null }>(items: T[]): T[] =>
  items.map((item, at) => ({ item, at })).sort((a, b) => launchRank(a.item.slug ?? "") - launchRank(b.item.slug ?? "") || a.at - b.at).map((x) => x.item);

// The pills above a listing: the store's categories in the shop's order, each once. Without `counts` every category is there. With them
// (product counts by category, as the store answers), a category with no products is left out, except the page being viewed (`keep`).
export const categoryChips = (
  categories: CategoryPage[],
  options: { counts?: Map<string, number> | null; keep?: string } = {}
): { name: string; slug: string }[] =>
  inLaunchOrder(categories.filter((c) => c.slug !== ALL_PRODUCTS_SLUG))
    .filter((c) => !options.counts || c.slug === options.keep || (options.counts.get(c.id) ?? 0) > 0)
    .map(({ name, slug }) => ({ name, slug }));

export type SeoTag ={ type?: string; children?: string; props?: { name?: string; content?: string }; disabled?: boolean };
type WixCategory = { id?: string; name?: string; slug?: string; description?: string; seoData?: { tags?: SeoTag[] } };

export const seoOf = (tags: SeoTag[] | undefined): { title: string | null; description: string | null } => {
  const live = (tags ?? []).filter((t) => !t.disabled);
  const title = live.find((t) => t.type === "title")?.children?.trim();
  const description = live.find((t) => t.type === "meta" && t.props?.name === "description")?.props?.content?.trim();
  return { title: title || null, description: description || null };
};

// The categories the store shows. Throws when the store cannot be read, so a page never calls a real category missing.
export const loadCategoryPages = async (fetchLike: FetchLike): Promise<CategoryPage[]> => {
  const response = await fetchLike(CATEGORIES_QUERY_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // The store sends a description only when asked for it, and at most 1,000 categories a request.
    body: JSON.stringify({ query: { cursorPaging: { limit: 1000 } }, fields: ["DESCRIPTION"], treeReference: { appNamespace: "@wix/stores", treeKey: null } }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(json?.categories)) {
    throw new Error(`Wix categories could not be read: ${response.status}`);
  }
  return (json.categories as WixCategory[]).flatMap((c) => {
    if (!c.id || !c.name || !c.slug) return [];
    const seo = seoOf(c.seoData?.tags);
    return [{ id: c.id, name: c.name.trim(), slug: c.slug, description: (c.description ?? "").trim(), seoTitle: seo.title, seoDescription: seo.description }];
  });
};

export const findCategory = (categories: CategoryPage[], slug: string): CategoryPage | undefined =>
  slug ? categories.find((c) => c.slug === slug) : undefined;

export const categoryHref = (slug: string): string => (slug === ALL_PRODUCTS_SLUG ? "/shop" : `/shop/${slug}`);

// Homepage category choices retain the shopper's filters without opening the shop or keeping a stale result page.
export const homeCategoryHref = (slug: string, query = ""): string => {
  const params = new URLSearchParams(query);
  params.delete("page");
  params.delete("name");
  if (slug) params.set("cat", slug);
  else params.delete("cat");
  const search = params.toString();
  return search ? `/?${search}` : "/";
};

// The title the shop wrote for search engines is used as written (it already carries the shop's name); otherwise the category's name
// goes through the site's title template.
export const categoryTitle = (category: CategoryPage): string | { absolute: string } =>
  category.seoTitle ? { absolute: category.seoTitle } : category.name;

// With nothing written for a launch category, its own line in the launch list is used, so each category has a description of its own.
export const categoryDescription = (category: CategoryPage): string => {
  const launch = LAUNCH_CATEGORIES.find((item) => isAddressOf(category.slug, item.slug));
  return (
    category.seoDescription ||
    category.description ||
    (launch ? `${launch.description} From Mwaleo Green Energy in Nairobi.` : `Shop ${category.name} from Mwaleo Green Energy in Nairobi.`)
  );
};

type Query = Record<string, string | string[] | undefined>;

// The old address of a category page, /shop?cat=<slug>, and where it now lives. Every other option the shopper had comes along.
// The slug is encoded, so whatever is in the option can only ever lead to a page inside the shop.
export const legacyCategoryTarget = (params: Query): string | null => {
  if (!("cat" in params)) return null;
  const first = Array.isArray(params.cat) ? params.cat[0] : params.cat;
  const slug = (first ?? "").trim();
  const rest = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "cat" || value == null) continue;
    for (const v of Array.isArray(value) ? value : [value]) rest.append(key, v);
  }
  const path = !slug || slug === "." || slug === ".." || slug === ALL_PRODUCTS_SLUG || slug.length > 100 ? "/shop" : `/shop/${encodeURIComponent(slug)}`;
  const query = rest.toString();
  return query ? `${path}?${query}` : path;
};

const FILTER_KEYS = ["name", "min", "max", "sort", "type"];

// A search or a filter makes a page that search engines should not list: the plain category page is the one that should rank.
export const hasFilters = (params: Query): boolean =>
  FILTER_KEYS.some((key) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() ? true : false;
  });
