import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// This site started as an export of a watch shop. None of that shop's name, domain, brands or categories belongs in the code,
// and none of its words should come back. Tests are left out of the search, so they can name what they guard against.
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sourceFiles(join(dir, entry.name))
      : /\.(tsx?|css|json|mjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : []
  );

const WATCH_SHOP = /watch ?fusion|watchfusion|casio|naviforce|poedagar|curren\b|gift[- ]?voucher|customizable-gifts|gents?-watches|ladies-watches|christmas|valentine/i;

describe("the storefront code", () => {
  it("holds nothing from the watch shop it started as", () => {
    const offenders = sourceFiles(join(process.cwd(), "src")).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) => (WATCH_SHOP.test(line) ? [`${file.replace(`${process.cwd()}/`, "")}:${index + 1}: ${line.trim().slice(0, 80)}`] : []))
    );
    expect(offenders).toEqual([]);
  });

  it("holds nothing from the watch shop in its settings", () => {
    const config = readFileSync(join(process.cwd(), "next.config.mjs"), "utf8");
    expect(config).not.toMatch(WATCH_SHOP);
    expect(config).not.toMatch(/gift-vouchers|return-policy/);
  });
});
