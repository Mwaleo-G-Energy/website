import { describe, expect, it } from "vitest";
import { boxesOverlap, fabShouldHide, type Box } from "@/lib/fabOverlap";

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });
const fab = box(300, 600, 356, 656);

describe("boxesOverlap", () => {
  it("is true when one box sits on the other", () => {
    expect(boxesOverlap(fab, box(200, 580, 340, 660))).toBe(true);
  });

  it("is false for boxes far apart", () => {
    expect(boxesOverlap(fab, box(16, 100, 170, 180))).toBe(false);
    expect(boxesOverlap(fab, box(16, 600, 170, 656))).toBe(false);
  });

  it("counts a near miss inside the gap as covering, so the icon never hugs a button", () => {
    expect(boxesOverlap(fab, box(200, 500, 296, 596), 8)).toBe(true);
    expect(boxesOverlap(fab, box(200, 500, 280, 580), 8)).toBe(false);
  });

  it("is true for boxes that only share an edge", () => {
    expect(boxesOverlap(fab, box(200, 500, 300, 600), 0)).toBe(false);
    expect(boxesOverlap(fab, box(200, 500, 301, 601), 0)).toBe(true);
  });
});

describe("fabShouldHide", () => {
  const cta = box(180, 590, 344, 660);

  it("hides while the page is scrolling", () => {
    expect(fabShouldHide(true, fab, [])).toBe(true);
  });

  it("stays visible once still when no quote button is under it", () => {
    expect(fabShouldHide(false, fab, [])).toBe(false);
    expect(fabShouldHide(false, fab, [box(16, 100, 170, 180)])).toBe(false);
  });

  it("steps aside once still when it would cover a quote button", () => {
    expect(fabShouldHide(false, fab, [box(16, 100, 170, 180), cta])).toBe(true);
  });

  it("stays visible when there is no icon box to measure", () => {
    expect(fabShouldHide(false, null, [cta])).toBe(false);
  });
});
