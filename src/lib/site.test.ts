import { expect, it } from "vitest";
import * as site from "./site";

it("publishes the www address in storefront links", () => {
  expect(site.SITE_URL).toBe("https://www.mwaleogreenenergy.co.ke");
});

it("has no second address for checkout returns, so every Wix return goes to the www host that is allowed in Wix", () => {
  expect(Object.keys(site).sort()).toEqual(["SITE_DESCRIPTION", "SITE_NAME", "SITE_URL"]);
});
