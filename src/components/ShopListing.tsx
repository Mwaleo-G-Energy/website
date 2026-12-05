import { Suspense } from "react";
import Link from "next/link";
import CatalogueSections from "@/components/CatalogueSections";
import ProductList from "@/components/ProductList";
import Filter from "@/components/Filter";
import CategoryChips from "@/components/CategoryChips";
import CategoryCarousel from "@/components/CategoryCarousel";
import ShopPlaceKeeper from "@/components/ShopPlaceKeeper";
import { wixClientServer } from "@/lib/wixClientServer";
import { getPriceBounds } from "@/lib/storeProducts";
import { categoryChips, categoryHref, hasFilters, LAUNCH_CATEGORIES, storeSlugFor, type CategoryPage } from "@/lib/categoryPages";
import { getCategoryCountsForRequest } from "@/lib/categoryData";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo";
import { listingHref } from "@/lib/shopPlace";
import { ChevronRightIcon } from "@/components/icons";

type Params = { [key: string]: string | string[] | undefined };

// What the shop page and every category page show: the heading, the category pills, the filters and the products.
// With no category it is the whole shop.
const ShopListing = async ({ category, categories, searchParams, embedded = false }: { embedded?: boolean; category: CategoryPage | null; categories: CategoryPage[]; searchParams: Params }) => {
  const Heading = embedded ? "h2" : "h1";
  const searched = typeof searchParams.name === "string" ? searchParams.name.trim() : "";
  const wixClient = await wixClientServer();
  const [bounds, counts] = await Promise.all([
    getPriceBounds((url, init) => wixClient.fetchWithAuth(url, init)),
    getCategoryCountsForRequest(),
  ]);

  // The categories the store has, each once and in the shop's order. One with no products stays out of the tabs until it has some.
  const chips = categoryChips(categories, { counts, keep: category?.slug });
  const currentHref = listingHref(embedded ? "/" : category ? categoryHref(category.slug) : "/shop", searchParams);
  const homeQuery = currentHref?.split("?")[1] ?? "";
  const activeSlug = searched ? null : category?.slug ?? "";
  const sections = chips.flatMap(({ slug }) => {
    const found = categories.find((item) => item.slug === slug);
    return found && (!category || found.id === category.id) ? [found] : [];
  });
  const cards = chips.flatMap(({ slug }) => {
    const found = categories.find((item) => item.slug === slug);
    if (!found) return [];
    const description = found.description
      || LAUNCH_CATEGORIES.find((item) => storeSlugFor([found], item.slug))?.description
      || `Browse our ${found.name.toLowerCase()}.`;
    return [{ name: found.name, slug: found.slug, description }];
  });

  return (
    <div className="px-4 md:px-8 lg:px-16 xl:px-32 2xl:px-64 relative">
      <ShopPlaceKeeper href={currentHref} />
      {!embedded && <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Shop", path: "/shop" },
              ...(category ? [{ name: category.name, path: categoryHref(category.slug) }] : []),
            ])
          ),
        }}
      />}
      <div className={embedded ? "pt-5 pb-3 md:pt-8 md:pb-6" : "pt-8 pb-6"}>
        <Heading className={`font-display ${embedded ? "text-3xl md:text-5xl" : "text-4xl md:text-5xl"} font-bold mb-2`}>
          {searched ? `Results for “${searched}”` : embedded ? "Solar equipment" : category?.name || "Shop all products"}
        </Heading>
        <p className="text-gray-600">
          {searched
            ? "Matching products from the whole shop"
            : embedded
              ? "Browse by category, compare prices and ask us for a quote."
            : category
              ? category.description || `Browse our ${category.name} collection`
              : "Browse our complete collection"}
        </p>
      </div>

      {/* Homepage: category cards on larger screens; on a phone, a single row of pills beside the filter button. */}
      {embedded
        ? <div className="hidden md:block"><CategoryCarousel categories={cards} activeSlug={activeSlug} homeQuery={homeQuery} /></div>
        : <CategoryChips chips={chips} activeSlug={activeSlug} />}

      <div className={embedded ? "mt-1 border-b border-gray-200 pb-3 md:mt-6 md:border-t md:py-5" : "mt-6 border-y border-gray-200 py-5"}>
        <Suspense fallback={<div className="h-16" />}>
          <Filter bounds={bounds} leading={embedded ? <CategoryChips chips={chips} activeSlug={activeSlug} homeQuery={homeQuery} /> : undefined} />
        </Suspense>
      </div>

      <div className="pb-8">
        <Suspense fallback={<div data-product-list-pending><ProductListSkeleton /></div>}>
          {embedded && sections.length > 0 ? <CatalogueSections categories={sections} searchParams={searchParams} /> : <ProductList
            categoryId={category?.id ?? ""}
            searchParams={searchParams}
            emptyMessage={!hasFilters(searchParams) && !searchParams.page ? "Coming soon." : undefined}
          />}
        </Suspense>
        {embedded && (
          <div className="mt-10 border-t border-gray-200 pt-8 md:mt-14">
            <Link href="/shop" className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-sm bg-brand-gold px-6 py-3 text-sm font-semibold text-brand-black transition-colors hover:bg-brand-gold-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy sm:w-auto">
              View all products
              <ChevronRightIcon className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

const ProductListSkeleton = () => (
  <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-12 lg:grid-cols-4">
    {[...Array(4)].map((_, i) => (
      <div key={i} className="flex flex-col gap-4">
        <div className="aspect-square w-full animate-pulse rounded-md bg-gray-200 lg:aspect-auto lg:h-80" />
        <div className="h-4 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200" />
      </div>
    ))}
  </div>
);

export default ShopListing;
