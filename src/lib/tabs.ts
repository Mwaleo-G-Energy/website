export type TabKey = "home" | "search" | "shop" | "contact";

export type Tab = { key: TabKey; label: string; href: string };

// The cart lives in the phone header (and the homepage's own header), so the tab it held now opens the product search.
export const TABS: Tab[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "search", label: "Search", href: "/search" },
  { key: "shop", label: "Shop", href: "/shop" },
  { key: "contact", label: "Contact", href: "/contact" },
];

// Which tab matches the page the shopper is on.
export const activeTab = (pathname: string): TabKey | null => {
  if (pathname === "/") return "home";
  if (pathname === "/search") return "search";
  if (pathname === "/shop" || pathname.startsWith("/shop/")) return "shop";
  if (pathname === "/contact") return "contact";
  return null;
};
