import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ShopPlaceKeeper from "@/components/ShopPlaceKeeper";

describe("ShopPlaceKeeper", () => {
  it("shows nothing: it only remembers where the shopper was, and puts them back", () => {
    expect(renderToStaticMarkup(<ShopPlaceKeeper href="/shop" />)).toBe("");
  });
});
