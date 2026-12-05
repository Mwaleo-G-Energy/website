import type { Metadata } from "next";
import Link from "next/link";
import ProductCardView from "@/components/ProductCard";
import { AskOnWhatsApp, SearchNotes } from "@/components/SearchResults";
import { getSearchIndex } from "@/lib/searchData";
import { SUGGESTIONS, searchProducts, workingSuggestions, type SearchProduct } from "@/lib/productSearch";

type Params = { [key: string]: string | string[] | undefined };

// What was searched for, trimmed and kept short.
const queryOf = (params: Params): string => {
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  return (raw ?? "").trim().slice(0, 100);
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const query = queryOf(await searchParams);
  return {
    title: query ? `Search results for “${query}”` : "Search products",
    // A results page is not a page to rank: the product and category pages are.
    robots: { index: false, follow: true },
    alternates: { canonical: "/search" },
  };
}

const Grid = ({ products }: { products: SearchProduct[] }) => (
  <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-12 lg:grid-cols-4">
    {products.map((product) => (
      <li key={product.id}>
        <ProductCardView product={product} specs={product.specs} />
      </li>
    ))}
  </ul>
);

const Suggestions = ({ items }: { items: string[] }) => (
  <ul className="mt-3 flex flex-wrap gap-2" aria-label="Suggested searches">
    {items.map((s) => (
      <li key={s}>
        <Link
          href={`/search?q=${encodeURIComponent(s)}`}
          className="inline-flex min-h-10 items-center rounded-full border border-gray-300 px-3.5 text-sm font-medium text-gray-800 transition-colors hover:border-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold motion-reduce:transition-none"
        >
          {s}
        </Link>
      </li>
    ))}
  </ul>
);

// The full results of a search, for "View all" in the search box and for anyone whose browser did not run the box's script.
export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const query = queryOf(await searchParams);

  let products: SearchProduct[] | null = null;
  try {
    products = await getSearchIndex();
  } catch (error) {
    console.error("SearchPage: search index failed", error);
  }

  const outcome = products && query ? searchProducts(products, query) : null;
  const exact = outcome ? outcome.hits.slice(0, outcome.exact) : [];
  const near = outcome ? outcome.hits.slice(outcome.exact) : [];
  const suggestions = products ? workingSuggestions(products) : SUGGESTIONS;

  return (
    <main className="px-4 pb-16 pt-6 md:px-8 md:pt-10 lg:px-16 xl:px-32 2xl:px-64">
      <h1 className="font-display text-2xl font-bold text-gray-900 md:text-3xl">{query ? <>Results for “{query}”</> : "Search products"}</h1>
      <form action="/search" role="search" className="mt-4 flex max-w-2xl gap-2">
        <label htmlFor="search-page-query" className="sr-only">
          Search products by model, size or type
        </label>
        <input
          id="search-page-query"
          type="search"
          name="q"
          defaultValue={query}
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Model, kW, kWh or product"
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-4 text-base text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
        />
        <button
          type="submit"
          className="min-h-12 rounded-lg bg-brand-black px-5 font-semibold text-white transition-colors hover:bg-brand-leaf focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 motion-reduce:transition-none dark:bg-brand-gold dark:text-brand-black"
        >
          Search
        </button>
      </form>

      {!products ? (
        <p data-search-state="error" className="mt-8 text-gray-600">
          We could not load the products right now. Please try again in a moment.
        </p>
      ) : !query ? (
        <section data-search-state="start" className="mt-8">
          <p className="text-gray-600">Search by model code, size or type. For example:</p>
          <Suggestions items={suggestions} />
        </section>
      ) : !outcome || outcome.hits.length === 0 ? (
        <section data-search-state="empty" className="mt-8 space-y-4">
          <p className="text-gray-800">No products match “{query}”. Try a model code or a size, or ask us directly.</p>
          <AskOnWhatsApp query={query}>Ask us about “{query}” on WhatsApp</AskOnWhatsApp>
          <Suggestions items={suggestions} />
        </section>
      ) : (
        <section data-search-state="results" className="mt-6" aria-label="Search results">
          <p className="text-sm text-gray-600">{outcome.hits.length === 1 ? "1 product" : `${outcome.hits.length} products`}</p>
          <div className="mt-3 max-w-2xl">
            <SearchNotes notes={outcome.notes} />
          </div>
          {exact.length > 0 && <Grid products={exact} />}
          {near.length > 0 && (
            <>
              {exact.length > 0 && <h2 className="mt-14 font-display text-xl font-bold text-gray-900">Closest sizes</h2>}
              <Grid products={near} />
            </>
          )}
          <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-gray-200 pt-6">
            <p className="text-gray-700">Not sure which one fits?</p>
            <AskOnWhatsApp query={query} />
          </div>
        </section>
      )}
    </main>
  );
}
