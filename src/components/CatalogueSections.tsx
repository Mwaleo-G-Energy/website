import Link from "next/link";
import ProductList from "@/components/ProductList";
import { categoryHref, type CategoryPage } from "@/lib/categoryPages";
import { listingHref } from "@/lib/shopPlace";
import { listProducts } from "@/lib/storeProducts";
import { wixClientServer } from "@/lib/wixClientServer";

type Params = Record<string, string | string[] | undefined>;

// Small category selections for the homepage. Fetching them together lets us omit empty sections and report an empty filter result.
export default async function CatalogueSections({ categories, searchParams }: { categories: CategoryPage[]; searchParams: Params }) {
  const wixClient = await wixClientServer();
  const results = await Promise.all(categories.map(async (category) => {
    try {
      const page = await listProducts((url, init) => wixClient.fetchWithAuth(url, init), {
        categoryId: category.id,
        name: searchParams.name,
        min: searchParams.min,
        max: searchParams.max,
        sort: searchParams.sort,
        limit: 4,
      });
      return { category, page };
    } catch (error) {
      console.error("CatalogueSections: category products failed", category.slug, error);
      return { category, page: null };
    }
  }));
  const visible = results.filter(({ page }) => page === null || page.items.length > 0);
  if (visible.length === 0) {
    return <p role="status" data-product-list-ready="empty" className="py-8 text-gray-600">No products match these filters. Try another category or price range.</p>;
  }
  const filters = { ...searchParams };
  delete filters.cat;
  delete filters.page;
  const sections = await Promise.all(visible.map(async ({ category, page }) => (
    <section key={category.id} aria-labelledby={`category-${category.slug}`}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-l-4 border-brand-gold bg-brand-cream px-4 py-3 md:px-5 md:py-4">
        <h3 id={`category-${category.slug}`} className="min-w-0 max-w-full break-words font-display text-2xl font-bold text-gray-900 md:text-4xl">{category.name}</h3>
        <Link href={listingHref(categoryHref(category.slug), filters) ?? categoryHref(category.slug)} aria-label={`View more ${category.name.toLowerCase()}`} className="ml-auto inline-flex min-h-11 items-center text-xs font-semibold text-gray-800 underline underline-offset-4 hover:text-brand-leaf-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold md:text-sm">View more</Link>
      </header>
      {page
        ? await ProductList({ categoryId: category.id, productsPage: page, paginate: false, headingLevel: "h4" })
        : <p className="py-6 text-gray-600">We could not load these products. Please refresh in a moment.</p>}
    </section>
  )));
  return <div data-product-list-ready={visible.some(({ page }) => page?.items.length) ? "ready" : "error"} className="space-y-12 py-6 md:space-y-16">{sections}</div>;
}
