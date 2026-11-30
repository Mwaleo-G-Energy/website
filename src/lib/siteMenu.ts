import { ALL_PRODUCTS_SLUG, inLaunchOrder } from "./categoryPages";

// What the phone's menu drawer lists: the store's categories in the shop's order, then the pages kept apart at the end.
// A category the store marks as hidden is never listed, and one the store does not have is never made up.
export type MenuCategory = { name: string; slug: string; visible?: boolean | null };
export type MenuPage = { name: string; href: string };
export type DrawerLink = { name: string; slug: string };

export const drawerMenu = (categories: MenuCategory[]): { links: DrawerLink[]; pages: MenuPage[] } => {
  const shown = categories.filter((c) => c.slug && c.name && c.visible !== false);
  // The store's All Products page is the whole shop. It is the first page of the drawer, under the store's own name for it.
  const everything = shown.find((c) => c.slug === ALL_PRODUCTS_SLUG);
  return {
    links: inLaunchOrder(shown.filter((c) => c.slug !== ALL_PRODUCTS_SLUG)).map(({ name, slug }) => ({ name, slug })),
    pages: [
      { name: everything?.name ?? "Shop", href: "/shop" },
      { name: "Deals", href: "/deals" },
    ],
  };
};
