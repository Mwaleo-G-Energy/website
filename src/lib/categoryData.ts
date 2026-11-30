import * as React from "react";
import { wixClientServer } from "@/lib/wixClientServer";
import { loadCategoryPages, type CategoryPage } from "@/lib/categoryPages";
import { categoryHasProducts, getCategoryCounts } from "@/lib/storeProducts";

// Next's server build of React remembers a function's answer for the length of one page request; other builds (the tests) have no
// such memory and just call it each time.
const forOneRequest = <T extends (...args: never[]) => Promise<unknown>>(fn: T): T => {
  const cache = (React as unknown as { cache?: <F>(f: F) => F }).cache;
  return cache ? cache(fn) : fn;
};

// The store's categories, read once for a whole page request however many parts of the page ask. Server only.
export const getCategoryPages = forOneRequest(async (): Promise<CategoryPage[]> => {
  const wixClient = await wixClientServer();
  return loadCategoryPages((url, init) => wixClient.fetchWithAuth(url, init));
});

// Whether a category has any product, read once per page request. Server only.
export const getCategoryHasProducts = forOneRequest(async (categoryId: string): Promise<boolean> => {
  const wixClient = await wixClientServer();
  return categoryHasProducts((url, init) => wixClient.fetchWithAuth(url, init), categoryId);
});

// Product counts for every category, read once per page request. Null when the store cannot say. Server only.
export const getCategoryCountsForRequest = forOneRequest(async (): Promise<Map<string, number> | null> => {
  const wixClient = await wixClientServer();
  return getCategoryCounts((url, init) => wixClient.fetchWithAuth(url, init));
});

