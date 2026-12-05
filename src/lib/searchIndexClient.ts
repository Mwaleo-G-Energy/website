import type { SearchProduct } from "@/lib/productSearch";

export const SEARCH_INDEX_URL = "/api/search-index";

let loaded: SearchProduct[] | null = null;
let pending: Promise<SearchProduct[]> | null = null;

// The search list for the search box, fetched once per visit. Opening the box again, or several parts of the page asking at once,
// reuse the same answer. A failure is not kept, so trying again fetches again.
export const loadSearchIndex = (fetchImpl: typeof fetch = fetch): Promise<SearchProduct[]> => {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = fetchImpl(SEARCH_INDEX_URL)
      .then(async (response) => {
        const json = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(json?.products)) throw new Error(`Search index request failed: ${response.status}`);
        loaded = json.products as SearchProduct[];
        return loaded;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
};

// For tests: forget the list so the next call fetches again.
export const forgetSearchIndex = () => {
  loaded = null;
  pending = null;
};
