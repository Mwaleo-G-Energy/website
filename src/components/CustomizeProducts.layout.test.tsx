import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./Add", () => ({ default: () => null }));

import CustomizeProducts from "@/components/CustomizeProducts";

const capacities = ["8 kW / 3 phase", "9.9 kW / 3 phase", "10 kW / 3 phase", "12 kW / 3 phase", "15 kW / 3 phase", "20 kW / 3 phase", "25 kW / 3 phase", "25 kW / 3 phase high voltage"];

const render = (optionName: string, choices: string[]) =>
  renderToStaticMarkup(
    <CustomizeProducts
      productId="p1"
      variants={[]}
      productOptions={[{ name: optionName, choices: choices.map((description) => ({ description, value: description })) }] as never}
      managed={false}
      basePrice={null}
      openingPrice={null}
      openingInStock={false}
      priceVaries={false}
      stockNumber={1}
    />
  );

describe("option choices on a phone", () => {
  const html = render("Capacity", capacities);

  it("wrap onto more rows instead of running off the side of the screen", () => {
    const list = html.match(/<ul[^>]*>/)?.[0] ?? "";
    expect(list).toContain("flex-wrap");
  });

  it("keep each choice on one line, so a long choice is not squeezed into a tall narrow box", () => {
    const items = html.match(/<li[^>]*>/g) ?? [];
    expect(items).toHaveLength(capacities.length);
    for (const item of items) expect(item).toContain("whitespace-nowrap");
  });

  it("shows every choice", () => {
    for (const label of capacities) expect(html).toContain(label);
  });

  it("wraps the colour choices too", () => {
    const colours = render("Color", ["Red", "Blue"]);
    expect(colours.match(/<ul[^>]*>/)?.[0]).toContain("flex-wrap");
  });
});
