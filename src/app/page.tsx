
import ThemeToggle from "@/components/ThemeToggle";
import ShopListing from "@/components/ShopListing";
import { getCategoryPages } from "@/lib/categoryData";
import type { CategoryPage } from "@/lib/categoryPages";
import styles from "./home.module.css";
import Image from "next/image";
import { LAUNCH_CATEGORIES } from "@/lib/categoryPages";
import CategoryCarousel from "@/components/CategoryCarousel";
import Skeleton from "@/components/Skeleton";
import Link from "next/link";
import { Suspense } from "react";
import { jsonLdScript, organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import { WHATSAPP_URL } from "@/lib/contact";

export const metadata = { alternates: { canonical: "/" } };

type SearchParams = { [key: string]: string | string[] | undefined };

async function HomeCatalogue({ searchParams }: { searchParams: SearchParams }) {
  let categories: CategoryPage[] = [];
  try {
    categories = await getCategoryPages();
  } catch (error) {
    console.error("HomePage: category list failed", error);
  }
  return <ShopListing category={null} categories={categories} searchParams={searchParams} embedded />;
}

export default function HomePage({ searchParams = {} }: { searchParams?: SearchParams }) {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(organizationJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(websiteJsonLd()) }} />
      <section className={styles.hero} data-home-hero aria-labelledby="hero-title">
        <Image src="/solar/solar-technician-hero.jpg" alt="Solar technician working on rooftop panels" fill sizes="100vw" priority className={styles.heroImage} />
        <div className={styles.heroShade} />
        <header className={styles.heroHeader}>
          <nav className={styles.heroNav} aria-label="Homepage navigation">
            <Link href="/" aria-label="Mwaleo Green Energy, home" className={styles.logo}>
              <Image src="/mwaleo-logo-horizontal.svg" alt="Mwaleo Green Energy" width={194} height={80} priority />
            </Link>
            <div className={styles.desktopLinks}>
              <Link href="/" aria-current="page">Home</Link>
              <Link href="/shop">Shop</Link>
              <Link href="/shop/off-grid-inverters">Inverters</Link>
              <Link href="/shop/lithium-batteries">Batteries</Link>
              <Link href="/shop/solar-kits">Solar kits</Link>
            </div>
            <div className={styles.navActions}><ThemeToggle /><Link href="/contact" className={styles.contact}>Contact us</Link></div>
            <details className={styles.mobileMenu}>
              <summary>Menu</summary>
              <div><Link href="/shop">Shop all</Link><Link href="/shop/off-grid-inverters">Inverters</Link><Link href="/shop/lithium-batteries">Batteries</Link><Link href="/shop/solar-kits">Solar kits</Link><Link href="/contact">Contact us</Link></div>
            </details>
          </nav>
        </header>
        <div className={styles.heroCopy}>
          <h1 id="hero-title">Shop solar, batteries, inverters <span>&amp; accessories.</span></h1>
          <p>Find solar equipment for your home or business, and get help choosing a system that fits.</p>
          <div className={styles.heroActions}>
            <Link href="#home-products" className={styles.primary}>Shop solar accessories</Link>
            <Link href="/contact" className={styles.secondary}>Request solar installation</Link>
          </div>
        </div>
      </section>
      <section aria-labelledby="shop-categories" className={`${styles.categorySection} px-4 py-12 md:px-8 md:py-16 lg:px-16 xl:px-32 2xl:px-64`}>
        <h2 id="shop-categories" className="mb-6 font-display text-3xl font-bold">Shop by category</h2>
        <CategoryCarousel categories={LAUNCH_CATEGORIES} />
      </section>
      <section id="home-products" aria-label="Product catalogue">
        <Suspense fallback={<Skeleton />}>
          <HomeCatalogue searchParams={searchParams} />
        </Suspense>
      </section>
      <section className={styles.closingHero} aria-labelledby="green-energy-title">
        <svg width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <filter id="green-energy-outline" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="erode" radius="1.4" result="interior" />
              <feComposite in="SourceGraphic" in2="interior" operator="out" />
            </filter>
            <filter id="green-energy-outline-mobile" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="erode" radius="0.7" result="interior" />
              <feComposite in="SourceGraphic" in2="interior" operator="out" />
            </filter>
          </defs>
        </svg>
        <Image
          src="/solar/solar-panels-footer.jpg"
          alt=""
          fill
          sizes="100vw"
          className={styles.closingImage}
        />
        <div className={styles.closingContent}>
          <h2 id="green-energy-title" className={styles.closingTitle}>GREEN ENERGY</h2>
          <div className={styles.closingActions}>
            <p>Solar equipment for your home or business.</p>
            {WHATSAPP_URL && (
              <a href={WHATSAPP_URL} className={styles.closingQuote} target="_blank" rel="noopener noreferrer">
                Get a quote on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
