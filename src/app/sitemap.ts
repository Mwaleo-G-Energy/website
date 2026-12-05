import { MetadataRoute } from "next";
import { wixClientServer } from "@/lib/wixClientServer";
import { SITE_URL } from "@/lib/site";
import { ALL_PRODUCTS_SLUG, categoryHref, loadCategoryPages } from "@/lib/categoryPages";
import { categoryHasProducts, hasDeals } from "@/lib/storeProducts";

const BASE_URL = SITE_URL;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/shop`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  // A page for each category the store shows and that has products, at its own address. Without them the shop still lists everything else.
  const categoryPages: MetadataRoute.Sitemap = [];
  try {
    const wixClient = await wixClientServer();
    const fetchLike = (url: string, init?: RequestInit) => wixClient.fetchWithAuth(url, init);
    const categories = (await loadCategoryPages(fetchLike)).filter((category) => category.slug !== ALL_PRODUCTS_SLUG);
    // A category with no products stays out of the sitemap until it has some.
    const stocked = await Promise.all(categories.map((category) => categoryHasProducts(fetchLike, category.id)));
    for (const category of categories.filter((_, index) => stocked[index])) {
      categoryPages.push({
        url: `${BASE_URL}${categoryHref(category.slug)}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.8,
      });
    }
  } catch (error) {
    console.error("Error generating category sitemap:", error);
  }

  // Every product, page by page. A product with no slug has no page, and an address is listed once.
  const productPages: MetadataRoute.Sitemap = [];
  try {
    const wixClient = await wixClientServer();
    const seen = new Set<string>();
    let page = await wixClient.products.queryProducts().limit(100).find();
    for (let pages = 0; pages < 20; pages++) {
      for (const product of page.items) {
        if (!product.slug || seen.has(product.slug)) continue;
        seen.add(product.slug);
        productPages.push({
          url: `${BASE_URL}/${product.slug}`,
          lastModified: product.lastUpdated ? new Date(product.lastUpdated) : new Date(),
          changeFrequency: "weekly" as const,
          priority: 0.7,
        });
      }
      if (!page.hasNext()) break;
      page = await page.next();
    }
  } catch (error) {
    console.error("Error generating product sitemap:", error);
  }

  // The deals page is listed only while something is on sale; an empty offers list is not a page to rank.
  try {
    const wixClient = await wixClientServer();
    if (await hasDeals((url, init) => wixClient.fetchWithAuth(url, init))) {
      staticPages.splice(2, 0, { url: `${BASE_URL}/deals`, changeFrequency: "daily", priority: 0.8 });
    }
  } catch (error) {
    console.error("Error checking deals for the sitemap:", error);
    staticPages.splice(2, 0, { url: `${BASE_URL}/deals`, changeFrequency: "daily", priority: 0.8 });
  }

  return [...staticPages, ...categoryPages, ...productPages];
}
