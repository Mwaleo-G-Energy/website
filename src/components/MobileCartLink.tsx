"use client";

import Image from "next/image";
import Link from "next/link";
import { useCartStore } from "@/hooks/useCartStore";

// Cart shortcut for the phone header. NavIcons is mounted on every screen size (hidden by CSS on phones)
// and loads the cart into the store, so this only reads the item count. The homepage's header stays white in the dark theme, so
// there the icon keeps its dark colour (`invertInDark` false). `hideWhenEmpty` keeps a busy header clear until
// something is in the cart.
const MobileCartLink = ({ invertInDark = true, hideWhenEmpty = false }: { invertInDark?: boolean; hideWhenEmpty?: boolean }) => {
  const { counter } = useCartStore();
  if (hideWhenEmpty && counter < 1) return null;

  return (
    <Link
      href="/cart"
      aria-label={counter > 0 ? `Cart, ${counter} items` : "Cart"}
      className="relative p-2"
    >
      <Image src="/cart.png" unoptimized alt="" width={24} height={24} className={invertInDark ? "dark:invert" : undefined} />
      {counter > 0 && (
        <span className="absolute top-0 -right-1 min-w-5 h-5 px-1 rounded-full bg-brand-gold text-gray-900 text-xs font-bold flex items-center justify-center">
          {counter}
        </span>
      )}
    </Link>
  );
};

export default MobileCartLink;
