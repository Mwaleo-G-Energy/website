import type { Metadata } from "next";
import { seoOf, type SeoTag } from "@/lib/categoryPages";
import { SHOP_OPENING_HOURS } from "@/lib/contact";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

// What search engines and link previews are told about a page. The shop's own wording from the store (the SEO title and description
// it writes for a product or a category) comes first; anything it has not written is made here, once, the same way everywhere.

// The named entities an editor is likely to produce. Numbers (&#8217; and &#x2019;) are read separately.
const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…",
  deg: "°", pound: "£", times: "×", reg: "®", copy: "©", trade: "™",
};

const decodeEntities = (text: string): string =>
  text.replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (whole, dec, hex, name) => {
    if (name) return NAMED[String(name).toLowerCase()] ?? whole;
    const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0xffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCharCode(code) : whole;
  });

// The words of a piece of HTML as one line of plain text. Paragraphs, list items and line breaks become spaces, so words never run together.
export const plainText = (html: string | null | undefined): string =>
  decodeEntities(
    (html ?? "")
      .replace(/<\/(p|li|ul|ol|div|h[1-6])>|<br\s*\/?>/gi, " ")
      // A tag starts with "<" and a letter (or "/", "!", "?") and ends at the next ">" with no "<" between, so a bare "<" in a sentence
      // stays text, and the scan can never run on past the next "<".
      .replace(/<[/!?]?[a-zA-Z][^<>]*>|<![^<>]*>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();

const MAX_DESCRIPTION = 155;
const SHORTEST_SENTENCE = 60;

// A line short enough for a search result: the last whole sentence that fits, or else the last whole word with an ellipsis.
export const summarise = (text: string, max = MAX_DESCRIPTION): string => {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  let end = -1;
  for (const mark of [". ", "! ", "? "]) end = Math.max(end, head.lastIndexOf(mark));
  if (end >= SHORTEST_SENTENCE) return head.slice(0, end + 1);
  const words = head.slice(0, head.lastIndexOf(" ")).replace(/[\s,;:.\-–]+$/, "");
  return `${words}…`;
};

export type ProductSeo = {
  name: string;
  slug: string;
  description?: string | null;
  seoTags?: SeoTag[];
  imageUrl?: string | null;
  imageUrls?: string[];
  sku?: string | null;
  brand?: string | null;
  price?: number | null;
  // The lowest and highest option price, and how many options, when the options are priced differently.
  priceRange?: { low: number; high: number; count: number } | null;
  inStock?: boolean;
};

// The shop sells one brand, Felicity Solar. A product shows the brand entered for it in the store, and Felicity Solar when none is.
export const DEFAULT_BRAND = "Felicity Solar";

export const brandOf = (brand?: string | null): string => brand?.trim() || DEFAULT_BRAND;

const productUrl = (slug: string) => `${SITE_URL}/${slug}`;

const productDescription = (p: ProductSeo): string => {
  const seo = seoOf(p.seoTags);
  return seo.description || summarise(plainText(p.description)) || `Buy ${p.name} at ${SITE_NAME}.`;
};

export const productMetadata = (p: ProductSeo): Metadata => {
  const seo = seoOf(p.seoTags);
  const description = productDescription(p);
  const shareTitle = seo.title ?? `${p.name} | ${SITE_NAME}`;
  const image = p.imageUrl ? { url: p.imageUrl, alt: p.name } : { url: "/share-image.png", alt: SITE_NAME };
  return {
    title: seo.title ? { absolute: seo.title } : p.name,
    description,
    alternates: { canonical: productUrl(p.slug) },
    openGraph: { type: "website", locale: "en_KE", siteName: SITE_NAME, title: shareTitle, description, url: productUrl(p.slug), images: [image] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [image.url] },
  };
};

export const productJsonLd = (p: ProductSeo): object => {
  const brand = brandOf(p.brand);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    url: productUrl(p.slug),
    image: p.imageUrls && p.imageUrls.length > 0 ? p.imageUrls : p.imageUrl ? [p.imageUrl] : undefined,
    description: productDescription(p),
    sku: p.sku || undefined,
    brand: brand ? { "@type": "Brand", name: brand } : undefined,
    // An offer with no price is rejected by search engines, so a product with no price has none. Options priced differently are
    // given as a range.
    offers:
      p.price == null
        ? p.priceRange
          ? {
              "@type": "AggregateOffer",
              url: productUrl(p.slug),
              lowPrice: p.priceRange.low,
              highPrice: p.priceRange.high,
              offerCount: p.priceRange.count,
              priceCurrency: "KES",
              availability: p.inStock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
              itemCondition: "https://schema.org/NewCondition",
              seller: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
            }
          : undefined
        : {
            "@type": "Offer",
            url: productUrl(p.slug),
            price: p.price,
            priceCurrency: "KES",
            availability: p.inStock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
          },
  };
};

// What a page tells link previews about itself: its own address, the shop's name and the share picture. The page's own title and
// description are filled in by Next. (A page that sets this replaces the layout's, so each one asks for it.)
export const pageShare = (path: string) => ({
  type: "website" as const,
  locale: "en_KE",
  siteName: SITE_NAME,
  url: `${SITE_URL}${path}`,
  images: [{ url: "/share-image.png", width: 1200, height: 630, alt: SITE_NAME }],
});

export const breadcrumbJsonLd = (trail: { name: string; path: string }[]): object => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: trail.map((step, i) => ({ "@type": "ListItem", position: i + 1, name: step.name, item: `${SITE_URL}${step.path}` })),
});

export const organizationJsonLd = (): object => ({
  "@context": "https://schema.org",
  "@type": "Store",
  "@id": `${SITE_URL}/#store`,
  name: SITE_NAME,
  url: SITE_URL,
  image: `${SITE_URL}/share-image.png`,
  logo: `${SITE_URL}/apple-icon.png`,
  description: SITE_DESCRIPTION,
  currenciesAccepted: "KES",
  address: { "@type": "PostalAddress", streetAddress: "Gaberone Plaza, 3rd Floor, Rm T17", addressLocality: "Nairobi", addressCountry: "KE" },
  department: [
    {
      "@type": "Store",
      name: `${SITE_NAME}, Kilifi`,
      address: { "@type": "PostalAddress", streetAddress: "Olaitiptip Market", addressLocality: "Kilifi", addressCountry: "KE" },
    },
  ],
  openingHoursSpecification: SHOP_OPENING_HOURS.map(({ dayOfWeek, opens, closes }) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: dayOfWeek.map((day) => `https://schema.org/${day}`),
    opens,
    closes,
  })),
});

export const websiteJsonLd = (): object => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
});

// The text to put inside a script tag. A "<" is written as its code, so a product name can never close the tag early.
export const jsonLdScript = (data: object): string => JSON.stringify(data).replace(/</g, "\\u003c");
