import type { ProductCard } from "@/lib/storeProducts";

// Finding products the way shoppers describe them: a model code or part of one ("ivem6048", "6048"), a size with its unit ("6kw",
// "6000W", "5 kWh", "48v", "200Ah"), plain words ("hybrid inverter", "lithium battery") or a mix of these.
// Everything here only reads what the shop already publishes: names, categories and the numbers in each product's specifications.
// The same code runs on the results page (on the server) and in the search box (in the browser), so both always agree.

// What a number measures. Power covers watts and volt-amperes, energy covers watt-hours, and charge covers amp-hours.
export type Kind = "power" | "energy" | "voltage" | "charge";

// A size a product is sold at, in watts, watt-hours, volts or amp-hours. A range ("8–12 kW") has min below max.
export type Facet = { kind: Kind; min: number; max: number };

export type Phase = "single" | "three";

// One product as the search knows it: its card, plus the facts it is searched by.
export type SearchProduct = ProductCard & {
  categories: string[];
  phases: Phase[];
  facets: Facet[];
  // Two or three short sizes to show under the name, such as "6 kW" and "48 V".
  specs: string[];
};

export type SearchOutcome = {
  hits: SearchProduct[];
  // The first `exact` hits have every size asked for. The rest are the nearest sizes the shop has, below and above.
  exact: number;
  // Shown above the results when the search had to settle for something near what was asked.
  notes: string[];
};

// Subscript digits appear in names such as "LiFePO₄".
const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

// Lower case, plain digits, and one spelling for each phase, so "Three-Phase", "3 phase" and "3ph" all read "threephase".
export const normalize = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[₀-₉]/g, (d) => String(SUBSCRIPT.indexOf(d)))
    .replace(/(?<![a-z0-9])(?:3|three)[\s-]*(?:phase|ph)(?![a-z])/g, " threephase ")
    .replace(/(?<![a-z0-9])(?:1|single|one)[\s-]*(?:phase|ph)(?![a-z])/g, " singlephase ");

// Letters and digits only.
export const squash = (text: string): string => text.replace(/[^\p{L}\p{N}]/gu, "");

const UNITS: Record<string, { kind: Kind; factor: number }> = {
  kwh: { kind: "energy", factor: 1000 },
  wh: { kind: "energy", factor: 1 },
  kva: { kind: "power", factor: 1000 },
  va: { kind: "power", factor: 1 },
  kw: { kind: "power", factor: 1000 },
  w: { kind: "power", factor: 1 },
  ah: { kind: "charge", factor: 1 },
  v: { kind: "voltage", factor: 1 },
};

// A number with its unit, or a range of numbers with one unit ("8–12 kW", "44.8–57.6V"). The number must stand on its own, so a model
// code like "G12V200AH" is not read as 12 volts. The longer units come first so "kWh" is never read as "kW".
const QUANTITY = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)*)(?:\s*(?:-|–|—|~|to)\s*(\d+(?:[.,]\d+)*))?\s*(kwh|wh|kva|va|kw|w|ah|v)(?![a-z])/gu;

// "6,000" is six thousand, and "2,56" is two point five six.
const toNumber = (text: string): number => {
  const plain = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text.replace(",", ".");
  return Number(plain);
};

export type Quantity = Facet & { start: number; end: number };

// Every size written in a piece of text, with where it sits, so the caller can cut it out.
export const quantitiesIn = (text: string): Quantity[] => {
  const found: Quantity[] = [];
  for (const match of Array.from(normalize(text).matchAll(QUANTITY))) {
    const unit = UNITS[match[3]];
    const low = toNumber(match[1]);
    const high = match[2] === undefined ? low : toNumber(match[2]);
    if (!unit || !Number.isFinite(low) || !Number.isFinite(high) || low <= 0) continue;
    const [min, max] = low <= high ? [low, high] : [high, low];
    found.push({ kind: unit.kind, min: min * unit.factor, max: max * unit.factor, start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  }
  return found;
};

const trim = (n: number) => String(Math.round(n * 100) / 100);

const valueLabel = (kind: Kind, n: number): string => {
  if (kind === "power") return n >= 1000 ? `${trim(n / 1000)} kW` : `${trim(n)} W`;
  if (kind === "energy") return n >= 1000 ? `${trim(n / 1000)} kWh` : `${trim(n)} Wh`;
  if (kind === "voltage") return `${trim(n)} V`;
  return `${trim(n)} Ah`;
};

// "6 kW", or "8–12 kW" for a range.
export const facetLabel = ({ kind, min, max }: Facet): string => {
  if (min === max) return valueLabel(kind, min);
  const low = valueLabel(kind, min);
  const high = valueLabel(kind, max);
  const unit = high.split(" ")[1];
  return low.endsWith(` ${unit}`) ? `${low.split(" ")[0]}–${high}` : `${low}–${high}`;
};

// Words that say nothing about which product is meant.
const STOP_WORDS = new Set([
  "a", "an", "the", "for", "and", "or", "of", "to", "in", "on", "with", "by", "my", "me", "i", "we", "need", "want", "looking",
  "show", "buy", "price", "prices", "cost", "how", "much", "is", "are", "what", "which", "best", "good", "cheap", "kenya", "nairobi",
  // Every product in the shop is Felicity Solar, so the brand narrows nothing. If other brands arrive, remove these two.
  "felicity", "felicitysolar",
]);

// Shoppers' words for the same thing. Each word is matched by any of its stand-ins.
const SYNONYMS: Record<string, string[]> = {
  lithium: ["lithium", "lifepo4"],
  lifepo4: ["lifepo4", "lithium"],
  lfp: ["lifepo4", "lithium"],
  batter: ["batter"],
  betri: ["batter"],
  invertor: ["inverter"],
  inverta: ["inverter"],
  module: ["panel"],
  kit: ["kit", "system"],
  system: ["system", "kit"],
  package: ["kit", "system"],
  bundle: ["kit", "system"],
  offgrid: ["offgrid"],
  house: ["home"],
};

// Plural and singular match each other: "batteries" and "battery" both become "batter", "inverters" becomes "inverter".
export const stem = (word: string): string => {
  if (/\d/.test(word)) return word;
  if (word.length >= 5 && word.endsWith("ies")) return word.slice(0, -3);
  if (word.length >= 5 && word.endsWith("y")) return word.slice(0, -1);
  if (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
};

type ParsedQuery = { words: string[]; quantities: Facet[] };

// Splits what was typed into sizes and words. A lone number of one or two digits is left out: "5" alone could mean anything.
export const parseQuery = (query: string): ParsedQuery => {
  const text = normalize(query);
  const found = quantitiesIn(query);
  let rest = text;
  for (const q of [...found].reverse()) rest = rest.slice(0, q.start) + " " + rest.slice(q.end);
  const words = rest
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !/^\d{1,2}$/.test(w));
  return { words: Array.from(new Set(words)), quantities: found.map(({ kind, min, max }) => ({ kind, min, max })) };
};

const PHASE_WORDS: Record<Phase, string> = { single: "singlephase", three: "threephase" };

// What a product's words are matched against: its name, its categories and its phase.
const haystacks = new WeakMap<SearchProduct, { name: string; all: string }>();
const haystackOf = (product: SearchProduct) => {
  let hay = haystacks.get(product);
  if (!hay) {
    const name = squash(normalize(product.name));
    const extra = squash(normalize([...product.categories, ...product.phases.map((p) => PHASE_WORDS[p])].join(" ")));
    hay = { name, all: name + "|" + extra };
    haystacks.set(product, hay);
  }
  return hay;
};

const standIns = (word: string): string[] => {
  const base = stem(word);
  return SYNONYMS[base] ?? SYNONYMS[word] ?? [base];
};

// How well one word fits a product: 0 when it is not there, more when it is in the name or the category, most when it starts a
// model code. A word in both the name and the category ("panel" for a solar panel) beats one in the name only (a kit "with 6 Panels").
const wordScore = (product: SearchProduct, word: string): number => {
  const hay = haystackOf(product);
  const options = standIns(word);
  if (!options.some((o) => hay.all.includes(o))) return 0;
  // A word with digits is most likely a model code: one that starts a code in brackets ranks first.
  if (/\d/.test(word) && /[a-z]/.test(word)) {
    // "(IVGM50KHP3G2 + FLH48100)" holds two codes, and either may be the one typed.
    const codes = Array.from(product.name.matchAll(/\(([^)]*)\)/g)).flatMap((m) => m[1].split("+").map((part) => squash(normalize(part))));
    if (codes.some((code) => code.startsWith(word))) return 20;
  }
  const inName = options.some((o) => hay.name.includes(o));
  const inCategory = options.some((o) => hay.all.slice(hay.name.length).includes(o));
  return (inName ? 3 : 1) + (inName && inCategory ? 2 : 0);
};

// How far a size sits from the size asked for: 0 when it covers it.
const TOLERANCE = 0.02;
const distance = (facet: Facet, wanted: Facet): number => {
  if (facet.max < wanted.min * (1 - TOLERANCE)) return wanted.min - facet.max;
  if (facet.min > wanted.max * (1 + TOLERANCE)) return facet.min - wanted.max;
  return 0;
};

const sameValue = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 1e-6;

const KIND_WORDS: Record<Kind, string> = { power: "sizes", energy: "capacities", voltage: "voltages", charge: "capacities" };

type Fit = { exact: boolean; near: boolean; gap: number };

// How one product fits one size asked for: exactly, as the nearest size below or above that the shop has, or not at all.
const fitter = (pool: SearchProduct[], wanted: Facet) => {
  const facets = pool.flatMap((p) => p.facets.filter((f) => f.kind === wanted.kind));
  const below = facets.filter((f) => distance(f, wanted) > 0 && f.max < wanted.min).reduce<number | null>((best, f) => (best === null || f.max > best ? f.max : best), null);
  const above = facets.filter((f) => distance(f, wanted) > 0 && f.min > wanted.max).reduce<number | null>((best, f) => (best === null || f.min < best ? f.min : best), null);
  const fit = (product: SearchProduct): Fit => {
    const own = product.facets.filter((f) => f.kind === wanted.kind);
    if (own.some((f) => distance(f, wanted) === 0)) return { exact: true, near: true, gap: 0 };
    const neighbour = own.filter((f) => (below !== null && sameValue(f.max, below)) || (above !== null && sameValue(f.min, above)));
    if (neighbour.length === 0) return { exact: false, near: false, gap: Infinity };
    return { exact: false, near: true, gap: Math.min(...neighbour.map((f) => distance(f, wanted) / Math.max(wanted.min, 1))) };
  };
  const closest = [below, above].filter((n): n is number => n !== null).map((n) => valueLabel(wanted.kind, n));
  return { fit, closest, listed: facets.length > 0 };
};

// The products that fit what was typed, best first: those with every size asked for, then those at the nearest sizes the shop
// has. Nothing typed finds nothing: the search box shows suggestions instead.
export const searchProducts = (products: SearchProduct[], query: string): SearchOutcome => {
  const { words, quantities } = parseQuery(query);
  const notes: string[] = [];
  if (words.length === 0 && quantities.length === 0) return { hits: [], exact: 0, notes };

  const scored = products.map((product, at) => {
    const scores = words.map((w) => wordScore(product, w));
    return { product, at, matched: scores.filter((s) => s > 0).length, score: scores.reduce((a, b) => a + b, 0) };
  });

  let pool = scored.filter((s) => s.matched === words.length);
  // When no product has every word, the ones with the most of them are better than an empty page.
  if (pool.length === 0 && words.length > 1) {
    const most = Math.max(...scored.map((s) => s.matched));
    if (most > 0) {
      pool = scored.filter((s) => s.matched === most);
      notes.push("No product matches every word. Showing the closest matches.");
    }
  }

  const sizes = quantities.map((wanted) => ({ wanted, ...fitter(pool.map((s) => s.product), wanted) }));
  // A size nothing here is listed at (a voltage for solar panels, say) cannot narrow anything, so it is set aside and said.
  for (const size of sizes) if (!size.listed && pool.length > 0) notes.push(`Nothing here is listed at ${facetLabel(size.wanted)}.`);
  const used = sizes.filter((size) => size.listed);

  const ranked = pool
    .map((s) => {
      const fits = used.map((size) => size.fit(s.product));
      return {
        ...s,
        exact: fits.every((f) => f.exact),
        near: fits.every((f) => f.near),
        gap: fits.reduce((sum, f) => sum + f.gap, 0),
        score: s.score + fits.filter((f) => f.exact).length * 5 + (s.product.stockStatus === "in_stock" ? 1 : 0),
      };
    })
    .filter((s) => s.near);

  const exact = ranked.filter((s) => s.exact).sort((a, b) => b.score - a.score || a.at - b.at);
  const near = ranked.filter((s) => !s.exact).sort((a, b) => a.gap - b.gap || b.score - a.score || a.at - b.at);

  if (exact.length === 0 && near.length > 0) {
    const missing = used.filter((size) => !pool.some((s) => size.fit(s.product).exact));
    if (missing.length === 0) notes.push("No product has every size asked for. Showing the closest.");
    for (const size of missing) {
      notes.push(`No ${facetLabel(size.wanted)} match. Showing the closest ${KIND_WORDS[size.wanted.kind]}: ${size.closest.join(" and ")}.`);
    }
  }

  const hits = [...exact, ...near].map((s) => s.product);
  return { hits, exact: exact.length, notes: hits.length > 0 ? notes : [] };
};

// Searches that return something in this shop, offered before anything is typed.
export const SUGGESTIONS = ["IVEM6048", "6 kW", "48V battery", "10 kWh", "Hybrid inverter", "Three-phase", "Solar kit", "Solar panel"];

export const workingSuggestions = (products: SearchProduct[]): string[] =>
  SUGGESTIONS.filter((s) => {
    const outcome = searchProducts(products, s);
    return outcome.exact > 0 && outcome.notes.length === 0;
  });
