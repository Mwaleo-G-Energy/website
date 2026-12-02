import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELIVERY_PREFIX,
  areasFromRates,
  feeToRefresh,
  goodsTotal,
  isFreeDelivery,
  sumMoney,
  deliveryLineName,
  formatKes,
  isDeliveryLine,
  needsDeliveryArea,
  searchAreas,
  type DeliveryRate,
} from "@/lib/delivery";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", "10000");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const rates: DeliveryRate[] = [
  { id: "r1", places: "NYAYO STADIUM / BUNYALA", road: "Mombasa Road", price: 250 },
  { id: "r2", places: "UNEP / GIGIRI / VILLAGE MARKET", road: "Limuru Road", price: 450 },
  { id: "r3", places: "NAIROBI WEST / SOUTH B / SOUTH C", road: "Mombasa Road", price: 350 },
  { id: "r4", places: "NAIROBI WEST", road: "Langata Road", price: 350 },
  { id: "r5", places: "Kilimani / Hurlingham", road: "Ngong Road", price: 300 },
  { id: "r6", places: "*DELTA / MUTHEHTHI", road: "Kiambu Road", price: 500 },
];
const areas = areasFromRates(rates);

describe("areasFromRates", () => {
  it("gives every place on a rate its own entry with the rate's road and price", () => {
    const gigiri = areas.find((a) => a.place === "Gigiri");
    expect(gigiri).toMatchObject({ road: "Limuru Road", price: 450 });
    expect(areas.filter((a) => a.road === "Limuru Road")).toHaveLength(3);
  });

  it("writes shouting capitals in normal capitals and leaves mixed case alone", () => {
    expect(areas.map((a) => a.place)).toContain("Nyayo Stadium");
    expect(areas.map((a) => a.place)).toContain("Kilimani");
  });

  it("drops stray marks such as a leading asterisk", () => {
    expect(areas.map((a) => a.place)).toContain("Delta");
  });

  it("gives each entry an id that is stable and unique, built from the rate it came from", () => {
    const ids = areas.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(areasFromRates(rates).map((a) => a.id)).toEqual(ids);
    expect(areas[0].id.startsWith("r1")).toBe(true);
  });

  it("skips empty names", () => {
    expect(areasFromRates([{ id: "x", places: " / ,/ ", road: "R", price: 100 }])).toEqual([]);
  });
});

describe("searchAreas", () => {
  const names = (q: string) => searchAreas(areas, q).map((a) => `${a.place} (${a.road})`);

  it("finds a place from the first letters, in any case", () => {
    expect(names("gig")).toEqual(["Gigiri (Limuru Road)"]);
    expect(names("KILI")).toEqual(["Kilimani (Ngong Road)"]);
  });

  it("finds a place from any word in its name", () => {
    expect(names("stadium")).toEqual(["Nyayo Stadium (Mombasa Road)"]);
  });

  it("shows the same place once for each road it is on, so the shopper picks the right fee", () => {
    expect(names("nairobi west")).toEqual(["Nairobi West (Langata Road)", "Nairobi West (Mombasa Road)"]);
  });

  it("puts places that start with the typing before places that only contain it", () => {
    const first = searchAreas(areas, "south")[0];
    expect(first.place).toBe("South B");
  });

  it("also matches the road name", () => {
    expect(names("ngong").length).toBeGreaterThan(0);
    expect(names("limuru")).toEqual(expect.arrayContaining(["Gigiri (Limuru Road)"]));
  });

  it("needs every word typed to match", () => {
    expect(names("gigiri mombasa")).toEqual([]);
  });

  it("ignores a single letter, empty typing and stray punctuation", () => {
    expect(searchAreas(areas, "g")).toEqual([]);
    expect(searchAreas(areas, "   ")).toEqual([]);
    expect(names("  kil.. ")).toEqual(["Kilimani (Ngong Road)"]);
  });

  it("never returns more than the limit", () => {
    expect(searchAreas(areas, "ro", 2).length).toBeLessThanOrEqual(2);
  });
});

describe("delivery cart line", () => {
  it("is named with the place, the road and nothing the shopper could mistake for a product", () => {
    const area = areas.find((a) => a.place === "Gigiri")!;
    expect(deliveryLineName(area)).toBe("Delivery: Gigiri, Limuru Road");
    expect(deliveryLineName(area).startsWith(DELIVERY_PREFIX)).toBe(true);
  });

  it("recognises a custom delivery item and keeps a catalogue product with the same name", () => {
    const fee = { customLineItem: true, productName: { original: "Delivery: Gigiri, Limuru Road" } };
    expect(isDeliveryLine(fee)).toBe(true);
    expect(isDeliveryLine({ ...fee, customLineItem: false })).toBe(false);
    expect(isDeliveryLine({ ...fee, catalogReference: { catalogItemId: "inverter" } })).toBe(false);
    expect(isDeliveryLine({ productName: { original: "Felicity IVEM6048-II" } })).toBe(false);
    expect(isDeliveryLine({ productName: { original: "Home Delivery Kit" } })).toBe(false);
    expect(isDeliveryLine({})).toBe(false);
  });
});

describe("formatKes", () => {
  it("writes shillings with thousands commas and keeps fractional amounts", () => {
    expect(formatKes(1250)).toBe("KES 1,250");
    expect(formatKes(3500.49)).toBe("KES 3,500.49");
    expect(formatKes(0)).toBe("KES 0");
  });
});

describe("needsDeliveryArea", () => {
  const product = { productName: { original: "Inverter" } };
  const fee = { customLineItem: true, productName: { original: "Delivery: Gigiri, Limuru Road" } };

  it("lets checkout through when the shop could not add the fee, so a fault never stops a sale", () => {
    expect(needsDeliveryArea(true, [product], true)).toBe(false);
    expect(needsDeliveryArea(true, [product], false)).toBe(true);
  });

  it("holds checkout back only when delivery fees are on and no area has been chosen", () => {
    expect(needsDeliveryArea(true, [product])).toBe(true);
    expect(needsDeliveryArea(true, [product, fee])).toBe(false);
    expect(needsDeliveryArea(false, [product])).toBe(false);
    expect(needsDeliveryArea(false, [product, fee])).toBe(false);
  });
});

describe("free delivery", () => {
  it("starts at Ksh 10,000 of goods: exactly 10,000 is free, and so is anything over", () => {
    expect(isFreeDelivery(9999.99)).toBe(false);
    expect(isFreeDelivery(10000)).toBe(true);
    expect(isFreeDelivery(10000.01)).toBe(true);
    expect(isFreeDelivery(13000)).toBe(true);
  });

  it("adds in whole cents, so a basket of exactly Ksh 10,000 in odd amounts is free and one cent less is not", () => {
    expect(sumMoney(["4742.70", "4148.02", "1109.28"])).toBe(10000);
    expect(isFreeDelivery(sumMoney(["4742.70", "4148.02", "1109.28"]))).toBe(true);
    expect(isFreeDelivery(sumMoney(["4742.70", "4148.02", "1109.27"]))).toBe(false);
    expect(sumMoney(["0.1", "0.2"])).toBe(0.3);
  });

  it("skips an amount it cannot read and treats an empty list as nothing", () => {
    expect(sumMoney(["100", "x", null, undefined, ""])).toBe(100);
    expect(sumMoney([])).toBe(0);
  });

  it("is never free when the total is not a real number", () => {
    expect(isFreeDelivery(NaN)).toBe(false);
    expect(isFreeDelivery(Infinity)).toBe(false);
  });

  it("adds up each product's price times its quantity, and skips a line it cannot read", () => {
    expect(goodsTotal([{ price: { amount: "6500.00" }, quantity: 2 }, { price: { amount: "3000" }, quantity: 1 }])).toBe(16000);
    expect(goodsTotal([{ price: { amount: "6500" }, quantity: 1 }, { price: { amount: "x" }, quantity: 3 }, { quantity: 2 }, { price: { amount: "100" } }])).toBe(6500);
    expect(goodsTotal([])).toBe(0);
  });
});

describe("feeToRefresh", () => {
  const gigiri = areas.find((a) => a.place === "Gigiri")!;
  const goods = (amount: string, quantity = 1) => ({ productName: { original: "Inverter" }, price: { amount }, quantity });
  const fee = (amount: string) => ({ customLineItem: true, productName: { original: deliveryLineName(gigiri) }, price: { amount }, quantity: 1 });

  it("asks for a refresh when the basket has gone over the line but the fee is still charged", () => {
    expect(feeToRefresh([goods("6500", 2), fee("450")], areas)).toEqual(gigiri);
  });

  it("asks for a refresh when the basket has dropped back but the delivery is still free", () => {
    expect(feeToRefresh([goods("6500"), fee("0")], areas)).toEqual(gigiri);
  });

  it("leaves a fee that already matches the basket alone", () => {
    expect(feeToRefresh([goods("6500", 2), fee("0")], areas)).toBeNull();
    expect(feeToRefresh([goods("6500"), fee("450")], areas)).toBeNull();
  });

  it("does not count the delivery line itself as goods", () => {
    expect(feeToRefresh([goods("6000"), fee("450")], areas)).toBeNull();
    expect(feeToRefresh([goods("9900"), fee("450")], areas)).toBeNull();
  });

  it("does nothing without a delivery line, without products, or for an area the shop no longer lists", () => {
    expect(feeToRefresh([goods("20000")], areas)).toBeNull();
    expect(feeToRefresh([fee("450")], areas)).toBeNull();
    expect(feeToRefresh([goods("20000"), { customLineItem: true, productName: { original: "Delivery: Mars, Red Road" }, price: { amount: "450" }, quantity: 1 }], areas)).toBeNull();
  });

  it("does nothing when the fee's price cannot be read", () => {
    expect(feeToRefresh([goods("20000"), fee("n/a")], areas)).toBeNull();
  });
});

it("does not apply free delivery without a confirmed threshold", () => {
  for (const threshold of [undefined, "", "0", "-1", "invalid"]) {
    vi.stubEnv("NEXT_PUBLIC_MWALEO_FREE_DELIVERY_FROM", threshold);
    expect(isFreeDelivery(100_000)).toBe(false);
  }
});
