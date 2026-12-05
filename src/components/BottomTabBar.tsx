"use client";

import Link from "next/link";
import { MessageSquare, Store } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSearchStore } from "@/hooks/useSearchStore";
import { TABS, activeTab, type TabKey } from "@/lib/tabs";
import { TabHomeIcon, TabSearchIcon } from "@/components/icons";

const ICONS: Record<TabKey, (props: { className?: string }) => JSX.Element> = {
  home: TabHomeIcon,
  search: TabSearchIcon,
  shop: (props) => <Store {...props} strokeWidth={1.5} strokeLinecap="square" />,
  contact: (props) => <MessageSquare {...props} strokeWidth={1.5} strokeLinecap="square" />,
};

// A compact Mwaleo navigation dock: leaf marks the current destination. The Search tab opens the search box over the page; it is
// still a link to the results page, so it works before the page's scripts load.
export const TabBarView = ({ pathname, onSearch }: { pathname: string; onSearch?: () => void }) => {
  const current = activeTab(pathname);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] md:hidden">
      <nav
        aria-label="Main"
        className="pointer-events-auto mx-auto max-w-md overflow-hidden rounded-2xl border border-gray-200 border-t-2 border-t-brand-leaf bg-white px-1 shadow-[0_8px_28px_-12px_rgba(20,24,27,0.38)] dark:border-gray-700 dark:border-t-brand-gold dark:bg-[#1f2428] dark:shadow-[0_8px_28px_-12px_rgba(0,0,0,0.85)]"
      >
        <ul className="grid grid-cols-4">
          {TABS.map((tab) => {
            const Icon = ICONS[tab.key];
            const active = current === tab.key;
            return (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  {...(tab.key === "search"
                    ? {
                        "aria-haspopup": "dialog" as const,
                        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
                          if (!onSearch) return;
                          event.preventDefault();
                          onSearch();
                        },
                      }
                    : {})}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold ${
                    active ? "font-semibold text-brand-leaf-ink dark:text-brand-gold" : "text-gray-600 active:text-brand-leaf-ink dark:active:text-white"
                  }`}
                >
                  <span className={`relative flex h-8 w-12 items-center justify-center rounded-lg transition-colors ${active ? "bg-brand-leaf/10 dark:bg-brand-gold/10" : ""}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="text-[10px] font-semibold">{tab.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
};

// Reads the current page, and opens the search box from the Search tab.
const BottomTabBar = () => {
  const pathname = usePathname();
  const openSearch = useSearchStore((state) => state.openSearch);
  return <TabBarView pathname={pathname} onSearch={openSearch} />;
};

export default BottomTabBar;
