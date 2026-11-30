import { expect, it } from "vitest";
import { SITE_URL, WIX_CHECKOUT_RETURN_ORIGIN } from "./site";

it("publishes the www address in storefront links", () => {
  expect(SITE_URL).toBe("https://www.mwaleogreenenergy.co.ke");
});

it("keeps checkout returns on their existing domain until www is confirmed in Wix", () => {
  expect(WIX_CHECKOUT_RETURN_ORIGIN).toBe("https://mwaleogreenenergy.co.ke");
});
