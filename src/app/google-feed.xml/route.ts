import { OAuthStrategy, createClient } from "@wix/sdk";
import { products } from "@wix/stores";
import { catalogProducts, withProductVariants } from "@/lib/catalogProducts";
import { loadCategoryPages } from "@/lib/categoryPages";
import { googleFeed } from "@/lib/googleFeed";

export const revalidate = 3600;
// Cache successful XML at the CDN, not in Next's ISR cache, which also stores caught 503s.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    // A fresh visitor client keeps the public feed independent of request cookies.
    const clientId = process.env.NEXT_PUBLIC_WIX_CLIENT_ID;
    if (!clientId) throw new Error("Wix client ID is missing.");
    const client = createClient({ modules: { products }, auth: OAuthStrategy({ clientId }) });
    const catalogue = await catalogProducts(client.products);
    const categories = await loadCategoryPages((url, init) => client.fetchWithAuth(url, init));
    const detailed = [];
    for (const product of catalogue) detailed.push(await withProductVariants(client.products, product));
    return new Response(googleFeed(detailed, categories), {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, s-maxage=3600, max-age=0",
      },
    });
  } catch {
    console.error("Google product feed: Wix catalogue could not be read.");
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
