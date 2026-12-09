import { describe, expect, it } from "vitest";
import {
  DEFAULT_BRAND,
  brandOf,
  breadcrumbJsonLd,
  jsonLdScript,
  organizationJsonLd,
  plainText,
  productJsonLd,
  pageShare,
  productMetadata,
  summarise,
  websiteJsonLd,
} from "@/lib/seo";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { SHOP_OPENING_HOURS } from "@/lib/contact";

const html =
  "<p>A 6 kW off-grid inverter with a built-in solar charger, a 48 V battery input and a clear LCD display.</p><p>Key features</p><ul><li>Pure sine wave output</li><li>Built-in MPPT solar charger</li></ul><p>Specifications</p><ul><li>Rated output: 6 kW</li></ul>";

describe("the shop's name", () => {
  it("is written one way, Mwaleo Green Energy", () => {
    expect(SITE_NAME).toBe("Mwaleo Green Energy");
  });
});

describe("plainText", () => {
  it("puts a space between paragraphs, list items and line breaks, so words do not run together", () => {
    const text = plainText(html);
    expect(text).toContain("LCD display. Key features Pure sine wave output Built-in MPPT solar charger Specifications");
    expect(text).not.toMatch(/display\.Key|outputBuilt/);
  });

  it("turns HTML entities into the characters they stand for, and squeezes spaces", () => {
    expect(plainText("<p>Felicity&#39;s &amp; Mwaleo&#x27;s inverters&nbsp;&nbsp;in   Nairobi</p>")).toBe("Felicity's & Mwaleo's inverters in Nairobi");
  });

  it("is empty for nothing at all", () => {
    expect(plainText(null)).toBe("");
    expect(plainText("  <p> </p> ")).toBe("");
  });

  it("decodes named accents and supplementary numeric characters", () => {
    expect(plainText("Caf&eacute; &NotEqualTilde; &#119070; &#x1d11e;")).toBe("Café ≂̸ 𝄞 𝄞");
  });

  it("keeps a bare less-than or greater-than sign in the text instead of treating it as a tag", () => {
    expect(plainText("Price < 5000 and > 3000, 5 < 6 > 4")).toBe("Price < 5000 and > 3000, 5 < 6 > 4");
    expect(plainText("<p>Under <b>5</b> mm</p>")).toBe("Under 5 mm");
  });

  it("reads the typographic characters Wix editors write, as names or as numbers", () => {
    expect(plainText("It&rsquo;s a &ldquo;solar&rdquo; inverter &ndash; 50&deg; &#8217; &#x2019; &hellip;")).toBe("It’s a “solar” inverter – 50° ’ ’ …");
    expect(plainText("&#99999999; &bogus;")).toBe("&#99999999; &bogus;");
  });

  it("stays fast on a huge text full of less-than signs", () => {
    const started = Date.now();
    plainText("<".repeat(200000));
    plainText("<a ".repeat(100000));
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("drops comments and doctype-like tags", () => {
    expect(plainText("a<!-- hidden -->b<!DOCTYPE html>c")).toBe("a b c");
  });

  it("leaves no tags behind, and no script text from a hostile description", () => {
    expect(plainText('<b>Hi</b><img src=x onerror="alert(1)"><br/>there')).toBe("Hi there");
  });
});

describe("summarise", () => {
  it("leaves a short text alone", () => {
    expect(summarise("A short sentence.")).toBe("A short sentence.");
  });

  it("stops at the end of the last whole sentence that fits, so a result never ends mid-spec", () => {
    const text = "A 6 kW off-grid inverter with a built-in solar charger, a 48 V battery input and a clear LCD display. Key features Pure sine wave output Built-in MPPT solar charger Specifications";
    const out = summarise(text);
    expect(out).toBe("A 6 kW off-grid inverter with a built-in solar charger, a 48 V battery input and a clear LCD display.");
    expect(out.length).toBeLessThanOrEqual(155);
  });

  it("falls back to the last whole word with an ellipsis when no sentence ends in time", () => {
    const out = summarise("word ".repeat(80).trim());
    expect(out.length).toBeLessThanOrEqual(156);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/\s…$/);
  });

  it("does not stop at a dot inside a model number or a size", () => {
    const out = summarise("Size 45.1 x 38 x 9.4 cm and a very long description of the inverter that goes on and on without any full stop for a long long time indeed so far and then some more words follow after it too");
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/45\.$/);
  });
});

describe("productMetadata", () => {
  const base = { name: "Felicity IVEM6048-II 6 kW Off-Grid Inverter", slug: "felicity-ivem6048-ii", description: html, imageUrl: "https://static.wixstatic.com/media/a.png", price: 6000, inStock: true };

  it("uses the title and description the shop wrote in the store for the product", () => {
    const m = productMetadata({ ...base, seoTags: [{ type: "title", children: "Felicity IVEM6048-II | 6 kW Off-Grid Inverter Nairobi" }, { type: "meta", props: { name: "description", content: "Buy it in Nairobi." } }] });
    expect(m.title).toEqual({ absolute: "Felicity IVEM6048-II | 6 kW Off-Grid Inverter Nairobi" });
    expect(m.description).toBe("Buy it in Nairobi.");
    expect(m.openGraph).toMatchObject({ title: "Felicity IVEM6048-II | 6 kW Off-Grid Inverter Nairobi", description: "Buy it in Nairobi." });
  });

  it("makes a clean description from the product's own text when the shop wrote none", () => {
    const m = productMetadata(base);
    expect(m.title).toBe(base.name);
    expect(m.description).toBe("A 6 kW off-grid inverter with a built-in solar charger, a 48 V battery input and a clear LCD display.");
  });

  it("falls back to a plain sentence naming the product when there is no text at all", () => {
    const m = productMetadata({ ...base, description: "" });
    expect(String(m.description)).toContain(base.name);
    expect(String(m.description)).toContain(SITE_NAME);
  });

  it("has one canonical address on the www site, and a share picture with the product's name as its text", () => {
    const m = productMetadata(base);
    expect(m.alternates?.canonical).toBe(`${SITE_URL}/felicity-ivem6048-ii`);
    expect(m.openGraph).toMatchObject({ url: `${SITE_URL}/felicity-ivem6048-ii`, siteName: SITE_NAME, images: [{ url: base.imageUrl, alt: base.name }] });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", images: [base.imageUrl] });
  });

  it("names the shop in the share title the same way as everywhere else", () => {
    const m = productMetadata(base);
    expect((m.openGraph as { title: string }).title).toBe(`${base.name} | ${SITE_NAME}`);
  });

  it("falls back to the site's own picture when the product has none", () => {
    const m = productMetadata({ ...base, imageUrl: null });
    expect(m.openGraph).toMatchObject({ images: [{ url: "/share-image.png" }] });
  });
});

describe("productJsonLd", () => {
  const p = { name: "Felicity IVEM6048-II", slug: "felicity-ivem6048-ii", description: html, imageUrl: "https://img/a.png", imageUrls: ["https://img/a.png", "https://img/b.png"], sku: "IVEM6048-II", brand: "Felicity Solar", price: 6000, inStock: true, seoTags: [] };

  it("describes the product with a clean description, its brand, its code and all its photos", () => {
    const ld = productJsonLd(p) as Record<string, any>;
    expect(ld["@type"]).toBe("Product");
    expect(ld.description).toBe("A 6 kW off-grid inverter with a built-in solar charger, a 48 V battery input and a clear LCD display.");
    expect(ld.brand).toEqual({ "@type": "Brand", name: "Felicity Solar" });
    expect(ld.sku).toBe("IVEM6048-II");
    expect(ld.image).toEqual(["https://img/a.png", "https://img/b.png"]);
    expect(ld.url).toBe(`${SITE_URL}/felicity-ivem6048-ii`);
  });

  it("gives the offer a price in shillings, whether it is in stock, that it is new, and who sells it", () => {
    const offer = (productJsonLd(p) as Record<string, any>).offers;
    expect(offer).toMatchObject({ "@type": "Offer", price: 6000, priceCurrency: "KES", availability: "https://schema.org/InStock", itemCondition: "https://schema.org/NewCondition", url: `${SITE_URL}/felicity-ivem6048-ii` });
    expect(offer.seller).toMatchObject({ "@type": "Organization", name: SITE_NAME });
    expect((productJsonLd({ ...p, inStock: false }) as Record<string, any>).offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("leaves out the offer for a product with no price, which search engines would reject", () => {
    expect(JSON.stringify(productJsonLd({ ...p, price: null }))).not.toContain('"offers"');
    expect((productJsonLd({ ...p, price: 0 }) as Record<string, any>).offers.price).toBe(0);
  });

  it("leaves out what the product does not have, instead of printing empty values", () => {
    const text = JSON.stringify(productJsonLd({ ...p, name: "Mounting rail", sku: null, brand: null, imageUrl: null, imageUrls: [] }));
    expect(text).not.toContain('"sku"');
    expect(text).not.toContain('"image"');
  });

  it("names Felicity Solar as the brand when the store has none", () => {
    const ld = productJsonLd({ ...p, name: "6 kW Off-Grid Inverter (IVEM6048-II)", brand: null }) as Record<string, any>;
    expect(ld.brand).toEqual({ "@type": "Brand", name: "Felicity Solar" });
  });

  it("uses the shop's own description for the product when the shop wrote one in the store", () => {
    const ld = productJsonLd({ ...p, seoTags: [{ type: "meta", props: { name: "description", content: "From the store." } }] }) as Record<string, any>;
    expect(ld.description).toBe("From the store.");
  });
});

describe("brandOf", () => {
  it("keeps the brand the shop entered in the store, without stray spaces", () => {
    expect(brandOf("Felicity Solar")).toBe("Felicity Solar");
    expect(brandOf(" Example Brand ")).toBe("Example Brand");
  });

  it("is Felicity Solar when the store has no brand for the product", () => {
    expect(brandOf(null)).toBe("Felicity Solar");
    expect(brandOf(undefined)).toBe("Felicity Solar");
    expect(brandOf("")).toBe("Felicity Solar");
    expect(brandOf("   ")).toBe("Felicity Solar");
  });

  it("is never empty", () => {
    expect(DEFAULT_BRAND).toBe("Felicity Solar");
  });
});

describe("breadcrumbJsonLd", () => {
  it("lists the trail from the home page, in order, with full addresses", () => {
    const ld = breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, { name: "Solar panels", path: "/shop/solar-panels" }]) as Record<string, any>;
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement.map((i: any) => [i.position, i.name, i.item])).toEqual([
      [1, "Home", `${SITE_URL}/`],
      [2, "Shop", `${SITE_URL}/shop`],
      [3, "Solar panels", `${SITE_URL}/shop/solar-panels`],
    ]);
  });
});

describe("organizationJsonLd", () => {
  const ld = organizationJsonLd() as Record<string, any>;

  it("does not offer a shorter name for Google to display", () => {
    expect(ld.name).toBe("Mwaleo Green Energy");
    expect(ld).not.toHaveProperty("alternateName");
  });

  it("publishes the confirmed store locality and omits unconfirmed contact details", () => {
    expect(ld["@type"]).toBe("Store");
    expect(ld.name).toBe(SITE_NAME);
    expect(ld.url).toBe(SITE_URL);
    expect(ld.address).toEqual({ "@type": "PostalAddress", streetAddress: "Gaberone Plaza, 3rd Floor, Rm T17", addressLocality: "Nairobi", addressCountry: "KE" });
    expect(ld.department).toEqual([
      {
        "@type": "Store",
        name: "Mwaleo Green Energy, Kilifi",
        address: { "@type": "PostalAddress", streetAddress: "Olaitiptip Market", addressLocality: "Kilifi", addressCountry: "KE" },
      },
    ]);
    for (const field of ["telephone", "email", "sameAs"]) {
      expect(ld).not.toHaveProperty(field);
    }
    expect(ld.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["https://schema.org/Monday", "https://schema.org/Tuesday", "https://schema.org/Wednesday", "https://schema.org/Thursday", "https://schema.org/Friday"],
        opens: "08:00",
        closes: "18:30",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["https://schema.org/Saturday"],
        opens: "10:00",
        closes: "18:00",
      },
    ]);
    expect(ld.openingHoursSpecification.some((spec: { dayOfWeek: string[] }) =>
      spec.dayOfWeek.includes("https://schema.org/Sunday")
    )).toBe(false);
  });
});

describe("pageShare", () => {
  it("gives a page its own address in link previews, with the shop's name and picture", () => {
    expect(pageShare("/deals")).toEqual({
      type: "website",
      locale: "en_KE",
      siteName: SITE_NAME,
      url: `${SITE_URL}/deals`,
      images: [{ url: "/share-image.png", width: 1200, height: 630, alt: SITE_NAME }],
    });
  });
});

describe("websiteJsonLd", () => {
  it("names the site and tells Google how to search it, through the shop's own search address", () => {
    const ld = websiteJsonLd() as Record<string, any>;
    expect(ld["@type"]).toBe("WebSite");
    expect(ld.name).toBe("Mwaleo Green Energy");
    expect(ld.url).toBe(SITE_URL);
    expect(ld).not.toHaveProperty("alternateName");
    expect(ld.potentialAction).toMatchObject({ "@type": "SearchAction", target: { urlTemplate: `${SITE_URL}/search?q={search_term_string}` }, "query-input": "required name=search_term_string" });
  });
});

describe("jsonLdScript", () => {
  it("cannot be broken out of by a product name that holds a closing script tag", () => {
    const out = jsonLdScript({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("productJsonLd price range", () => {
  it("uses an AggregateOffer when only a price range is known, and no offer when neither is", async () => {
    const { productJsonLd } = await import("@/lib/seo");
    const ranged = productJsonLd({ name: "IVGM range", slug: "ivgm", price: null, priceRange: { low: 860000, high: 1200000, count: 4 }, inStock: true }) as { offers?: Record<string, unknown> };
    expect(ranged.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 860000, highPrice: 1200000, offerCount: 4, priceCurrency: "KES", availability: "https://schema.org/InStock" });
    const priced = productJsonLd({ name: "IVEM", slug: "ivem", price: 55000, priceRange: { low: 1, high: 2, count: 2 } }) as { offers?: Record<string, unknown> };
    expect(priced.offers).toMatchObject({ "@type": "Offer", price: 55000 });
    expect((productJsonLd({ name: "Bare", slug: "bare", price: null }) as { offers?: unknown }).offers).toBeUndefined();
  });
});
