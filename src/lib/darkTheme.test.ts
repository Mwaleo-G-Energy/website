import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The grey scale is remapped for the dark theme (gray-100 is dark there and gray-900 is white), so it already flips by itself.
// A `dark:` grey on top flips it a second time: `dark:text-gray-100` is dark text on a dark page.
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

const offenders = (pattern: RegExp) =>
  sourceFiles(join(process.cwd(), "src")).flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, index) => (pattern.test(line) ? [`${file.replace(`${process.cwd()}/`, "")}:${index + 1}`] : []))
  );

describe("dark theme colours", () => {
  it("never puts a dark: grey text colour over the remapped grey scale", () => {
    expect(offenders(/dark:(?:hover:)?text-gray-\d+/)).toEqual([]);
  });

  it("never puts a dark: grey background or border over the remapped grey scale in the product page parts", () => {
    const files = ["src/app/[slug]/page.tsx", "src/components/ProductSpecs.tsx", "src/components/Add.tsx"];
    const found = offenders(/dark:(?:bg|border)-gray-\d+/).filter((hit) => files.some((file) => hit.startsWith(file)));
    expect(found).toEqual([]);
  });
});
