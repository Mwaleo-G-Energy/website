import { NextResponse } from "next/server";
import { getSearchIndex } from "@/lib/searchData";

// The product list the search box works from, fetched once when a shopper first opens it. Shared caches may keep it for five
// minutes and serve the old copy for an hour while a new one is fetched, so the box opens fast even on a slow connection.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await getSearchIndex();
    return NextResponse.json(
      { products },
      { headers: { "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600" } }
    );
  } catch (error) {
    console.error("Search index failed", error);
    return NextResponse.json({ error: "Search is not available right now." }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
