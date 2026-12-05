import { unstable_cache } from "next/cache";
import { OAuthStrategy, createClient } from "@wix/sdk";
import { LAUNCH_CATEGORIES, loadCategoryPages, storeSlugFor, type CategoryPage } from "@/lib/categoryPages";
import { loadSearchProducts } from "@/lib/searchIndex";
import type { SearchProduct } from "@/lib/productSearch";
import type { FetchLike } from "@/lib/storeProducts";

// The shop's own categories by id, named as the store names them. Other store categories (such as the homepage's featured list) are
// left out, so a word like "featured" never matches. When the categories cannot be read, products are still found by name and size.
export const categoryNamesFor = (categories: CategoryPage[]): Map<string, string> =>
  new Map(
    LAUNCH_CATEGORIES.flatMap((launch) => {
      const slug = storeSlugFor(categories, launch.slug);
      const category = slug ? categories.find((c) => c.slug === slug) : undefined;
      return category ? [[category.id, category.name] as [string, string]] : [];
    })
  );

export const buildSearchIndex = async (fetchLike: FetchLike): Promise<SearchProduct[]> => {
  let categories: CategoryPage[] = [];
  try {
    categories = await loadCategoryPages(fetchLike);
  } catch (error) {
    console.error("Search index: category list failed, products are indexed without categories", error);
  }
  return loadSearchProducts(fetchLike, categoryNamesFor(categories));
};

// A visitor's view of the store, with no shopper's sign-in, so one copy of the list serves everyone.
const visitorFetch = (): FetchLike => {
  const client = createClient({ modules: {}, auth: OAuthStrategy({ clientId: process.env.NEXT_PUBLIC_WIX_CLIENT_ID ?? "" }) });
  return (url, init) => client.fetchWithAuth(url, init);
};

// The search list, read from the store at most once every five minutes. A failed read is not kept, so the next request tries again.
// Server only.
export const getSearchIndex = unstable_cache(() => buildSearchIndex(visitorFetch()), ["search-index-v1"], { revalidate: 300 });
