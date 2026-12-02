import { Suspense } from "react";
import ProductList from "@/components/ProductList";
import Filter from "@/components/Filter";
import CategoryChips from "@/components/CategoryChips";
import ShopPlaceKeeper from "@/components/ShopPlaceKeeper";
import { wixClientServer } from "@/lib/wixClientServer";
import { getPriceBounds } from "@/lib/storeProducts";
import { categoryChips, categoryHref, hasFilters, type CategoryPage } from "@/lib/categoryPages";
import { getCategoryCountsForRequest } from "@/lib/categoryData";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo";
import { listingHref } from "@/lib/shopPlace";

type Params = { [key: string]: string | string[] | undefined };

// What the shop page and every category page show: the heading, the category pills, the filters and the products.
// With no category it is the whole shop.
const ShopListing = async ({ category, categories, searchParams, embedded = false }: { embedded?: boolean; category: CategoryPage | null; categories: CategoryPage[]; searchParams: Params }) => {
  const Heading = embedded ? "h2" : "h1";
  const searched = typeof searchParams.name === "string" ? searchParams.name.trim() : "";
  const wixClient = await wixClientServer();
  const bounds = await getPriceBounds((url, init) => wixClient.fetchWithAuth(url, init));

  // The categories the store has, each once and in the shop's order. One with no products stays out of the tabs until it has some.
  const chips = categoryChips(categories, { counts: await getCategoryCountsForRequest(), keep: category?.slug });
  const currentHref = listingHref(embedded ? "/" : category ? categoryHref(category.slug) : "/shop", searchParams);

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
          {searched ? `Results for “${searched}”` : category?.name || "Shop all products"}
        </Heading>
        <p className="text-gray-600">
          {searched
            ? "Matching products from the whole shop"
            : category
              ? category.description || `Browse our ${category.name} collection`
              : "Browse our complete collection"}
        </p>
      </div>

      <CategoryChips chips={chips} activeSlug={searched ? null : category ? category.slug : ""} compact={embedded} />

      <div className={`${embedded ? "mt-3 py-2 md:mt-6 md:py-5" : "mt-6 py-5"} border-y border-gray-200`}>
        <Suspense fallback={<div className="h-16" />}>
          <Filter bounds={bounds} />
        </Suspense>
      </div>

      <div className="pb-8">
        <Suspense fallback={<ProductListSkeleton />}>
          <ProductList
            categoryId={category?.id ?? ""}
            searchParams={searchParams}
            emptyMessage={!hasFilters(searchParams) && !searchParams.page ? "Coming soon." : undefined}
          />
        </Suspense>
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
