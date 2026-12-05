import { describe, expect, it } from "vitest";
import {
  facetLabel,
  normalize,
  parseQuery,
  quantitiesIn,
  searchProducts,
  stem,
  workingSuggestions,
  type SearchProduct,
} from "@/lib/productSearch";

let next = 0;
const product = (name: string, extra: Partial<SearchProduct> = {}): SearchProduct => ({
  id: `p${++next}`,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name,
  imageUrl: null,
  hoverImageUrl: null,
  priceLabel: "KES 1",
  compareAtLabel: null,
  discountPercent: null,
  stockStatus: "in_stock",
  categories: [],
  phases: [],
  facets: quantitiesIn(name).map(({ kind, min, max }) => ({ kind, min, max })),
  specs: [],
  ...extra,
});

const offGrid6 = product("6 kW Off-Grid Inverter for Home Backup (IVEM6048-II)", {
  categories: ["Off-grid inverters"],
  phases: ["single"],
  facets: [{ kind: "power", min: 6000, max: 6000 }, { kind: "voltage", min: 48, max: 48 }],
});
const offGrid4 = product("4 kW Off-Grid Inverter for 24 V Backup (IVEM4024-II)", { categories: ["Off-grid inverters"] });
const offGridRange = product("8–12 kW Off-Grid Inverter for Home Backup (IVEM8~12048-II)", { categories: ["Off-grid inverters"] });
const hybrid6 = product("6 kW Hybrid Solar Inverter for Home Backup (IVAM6048P1G1)", { categories: ["Hybrid inverters"] });
const threePhase = product("10–20 kW Three-Phase Hybrid Inverter Range (IVGM10~20kW-P3G1)", { categories: ["Hybrid inverters"], phases: ["three"] });
const kit5 = product("5 kW Hybrid Solar Kit, 5 kWh Battery, 6 Panels (IVEM5048)", { categories: ["Solar kits"] });
const battery10 = product("10 kWh LiFePO₄ Battery for 48 V Solar Storage (FLA48200)", { categories: ["Lithium batteries"] });
const battery5 = product("5 kWh LiFePO₄ Battery for 24 V Solar Storage (FLA24200WG2)", { categories: ["Lithium batteries"] });
const gel = product("12 V 200 Ah Deep-Cycle Gel Battery for Solar Backup (G12V200AH)", { categories: ["Gel batteries"] });
const panel = product("580 W Bifacial Solar Panel for High-Yield Arrays (GK-1-72HTBD-580M)", { categories: ["Solar panels"] });
const system = product("50 kW Hybrid Solar System with 61.44 kWh Battery (IVGM50KHP3G2 + FLH48100)", { categories: ["Commercial storage"] });

const shop = [offGrid6, offGrid4, offGridRange, hybrid6, threePhase, kit5, battery10, battery5, gel, panel, system];
const names = (query: string) => searchProducts(shop, query).hits.map((p) => p.name);

describe("quantitiesIn", () => {
  it("reads sizes in watts, kilowatts, volt-amperes, watt-hours, volts and amp-hours, in base units", () => {
    expect(quantitiesIn("6 kW")).toMatchObject([{ kind: "power", min: 6000, max: 6000 }]);
    expect(quantitiesIn("6000W")).toMatchObject([{ kind: "power", min: 6000 }]);
    expect(quantitiesIn("6kva")).toMatchObject([{ kind: "power", min: 6000 }]);
    expect(quantitiesIn("5.12 kWh")).toMatchObject([{ kind: "energy", min: 5120 }]);
    expect(quantitiesIn("48v")).toMatchObject([{ kind: "voltage", min: 48 }]);
    expect(quantitiesIn("200 Ah")).toMatchObject([{ kind: "charge", min: 200 }]);
  });

  it("reads thousands separators and ranges", () => {
    expect(quantitiesIn("6,000 W")).toMatchObject([{ kind: "power", min: 6000 }]);
    expect(quantitiesIn("8–12 kW")).toMatchObject([{ kind: "power", min: 8000, max: 12000 }]);
    expect(quantitiesIn("44.8-57.6V")).toMatchObject([{ kind: "voltage", min: 44.8, max: 57.6 }]);
  });

  it("never reads kWh as kW", () => {
    expect(quantitiesIn("10kwh").map((q) => q.kind)).toEqual(["energy"]);
  });

  it("does not read numbers inside a model code as sizes", () => {
    expect(quantitiesIn("G12V200AH")).toEqual([]);
    expect(quantitiesIn("IVEM6048-II")).toEqual([]);
  });
});

describe("normalize, stem and parseQuery", () => {
  it("spells every way of writing three-phase and single-phase the same", () => {
    for (const text of ["Three-Phase", "3 phase", "3ph", "three phase"]) expect(normalize(text)).toContain("threephase");
    for (const text of ["single-phase", "1 phase", "1ph"]) expect(normalize(text)).toContain("singlephase");
  });

  it("turns subscript digits into plain ones", () => {
    expect(normalize("LiFePO₄")).toBe("lifepo4");
  });

  it("matches plurals and singulars, but leaves model codes alone", () => {
    expect(stem("batteries")).toBe(stem("battery"));
    expect(stem("inverters")).toBe("inverter");
    expect(stem("kits")).toBe("kit");
    expect(stem("fla48200s")).toBe("fla48200s");
  });

  it("splits a search into sizes and words, dropping filler words and lone short numbers", () => {
    expect(parseQuery("I need a 6kw inverter for my house")).toEqual({
      words: ["inverter", "house"],
      quantities: [{ kind: "power", min: 6000, max: 6000 }],
    });
    expect(parseQuery("5").words).toEqual([]);
  });
});

describe("facetLabel", () => {
  it("writes sizes the way the shop does", () => {
    expect(facetLabel({ kind: "power", min: 6000, max: 6000 })).toBe("6 kW");
    expect(facetLabel({ kind: "power", min: 580, max: 580 })).toBe("580 W");
    expect(facetLabel({ kind: "power", min: 8000, max: 12000 })).toBe("8–12 kW");
    expect(facetLabel({ kind: "energy", min: 5120, max: 5120 })).toBe("5.12 kWh");
    expect(facetLabel({ kind: "voltage", min: 12, max: 24 })).toBe("12–24 V");
  });
});

describe("searchProducts by model code", () => {
  it("finds a full model code, with or without spaces and hyphens", () => {
    for (const query of ["IVEM6048-II", "ivem6048", "IVEM 6048"]) expect(names(query)).toEqual([offGrid6.name]);
  });

  it("finds part of a model code", () => {
    expect(names("6048")).toEqual(expect.arrayContaining([offGrid6.name, hybrid6.name]));
  });

  it("finds either code of a product with two", () => {
    expect(names("FLH48100")).toEqual([system.name]);
  });
});

describe("searchProducts by size", () => {
  it("treats 6000W, 6 kW and 6 kVA as the same size", () => {
    const six = names("6kw").slice(0, 2);
    expect(names("6000W").slice(0, 2)).toEqual(six);
    expect(names("6 kva").slice(0, 2)).toEqual(six);
    expect(six).toEqual(expect.arrayContaining([offGrid6.name, hybrid6.name]));
  });

  it("counts a range as covering every size inside it", () => {
    const outcome = searchProducts(shop, "10kw");
    expect(outcome.hits.slice(0, outcome.exact).map((p) => p.name)).toEqual(expect.arrayContaining([offGridRange.name, threePhase.name]));
  });

  it("puts exact sizes first, then the nearest sizes below and above, without a note when an exact one exists", () => {
    const outcome = searchProducts(shop, "6kw inverter");
    expect(outcome.notes).toEqual([]);
    const exact = outcome.hits.slice(0, outcome.exact);
    expect(exact.map((p) => p.name).sort()).toEqual([hybrid6.name, offGrid6.name].sort());
    expect(outcome.hits.slice(outcome.exact).map((p) => p.name)).toEqual(expect.arrayContaining([offGrid4.name, offGridRange.name]));
  });

  it("shows the closest sizes with a note when nothing has the size asked for", () => {
    const outcome = searchProducts(shop, "5kw inverter");
    expect(outcome.exact).toBe(0);
    expect(outcome.notes).toEqual(["No 5 kW match. Showing the closest sizes: 4 kW and 6 kW."]);
    expect(outcome.hits.map((p) => p.name).sort()).toEqual([offGrid4.name, offGrid6.name, hybrid6.name].sort());
  });

  it("finds batteries by capacity and voltage", () => {
    expect(names("10kwh battery")[0]).toBe(battery10.name);
    expect(searchProducts(shop, "48v battery").hits[0].name).toBe(battery10.name);
    expect(names("200ah")[0]).toBe(gel.name);
  });

  it("sets aside a size nothing found is listed at, and says so", () => {
    const outcome = searchProducts(shop, "panel 48v");
    expect(outcome.hits.map((p) => p.name).sort()).toEqual([kit5.name, panel.name].sort());
    expect(outcome.notes).toEqual(["Nothing here is listed at 48 V."]);
  });
});

describe("searchProducts by words", () => {
  it("matches the name and the category", () => {
    expect(names("home inverter").sort()).toEqual([offGrid6.name, offGridRange.name, hybrid6.name].sort());
    expect(names("gel")).toEqual([gel.name]);
  });

  it("knows shoppers' words for the same thing", () => {
    expect(names("lithium").sort()).toEqual([battery10.name, battery5.name].sort());
    expect(names("lifepo4").sort()).toEqual([battery10.name, battery5.name].sort());
    expect(names("solar system")).toEqual(expect.arrayContaining([kit5.name, system.name]));
  });

  it("finds three-phase products however it is written", () => {
    for (const query of ["three phase", "3-phase", "3ph"]) expect(names(query)).toEqual([threePhase.name]);
  });

  it("ranks the product a word is about above one that only mentions it", () => {
    expect(names("panel")[0]).toBe(panel.name);
    expect(names("panel")).toContain(kit5.name);
  });

  it("ignores the brand, since every product is Felicity", () => {
    const outcome = searchProducts(shop, "felicity 580w");
    expect(outcome.exact).toBe(1);
    expect(outcome.hits[0].name).toBe(panel.name);
  });

  it("falls back to the products with most of the words, and says so", () => {
    const outcome = searchProducts(shop, "gel fridge");
    expect(outcome.hits.map((p) => p.name)).toEqual([gel.name]);
    expect(outcome.notes).toEqual(["No product matches every word. Showing the closest matches."]);
  });

  it("finds nothing for nothing typed, and for words that match nothing", () => {
    expect(searchProducts(shop, "   ")).toEqual({ hits: [], exact: 0, notes: [] });
    expect(searchProducts(shop, "fridge")).toEqual({ hits: [], exact: 0, notes: [] });
  });

  it("puts in-stock products ahead of others that match as well", () => {
    const out = { ...offGrid6, id: "out", name: "6 kW Off-Grid Inverter (IVEM6048-OLD)", stockStatus: "out_of_stock" as const };
    expect(searchProducts([out, offGrid6], "6kw").hits[0].id).toBe(offGrid6.id);
  });
});

describe("workingSuggestions", () => {
  it("offers only suggestions that find an exact match in this shop", () => {
    const suggestions = workingSuggestions(shop);
    expect(suggestions).toContain("IVEM6048");
    expect(suggestions).toContain("6 kW");
    for (const s of suggestions) expect(searchProducts(shop, s).exact).toBeGreaterThan(0);
    expect(workingSuggestions([panel])).toEqual(["Solar panel"]);
  });
});
