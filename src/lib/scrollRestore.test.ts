import { describe, expect, it, vi } from "vitest";
import { restoreScroll } from "@/lib/scrollRestore";

const env = (tallEnoughAfter: number) => {
  let checks = 0;
  const scrolls: number[] = [];
  const timers: (() => void)[] = [];
  return {
    scrolls,
    timers,
    checks: () => checks,
    api: {
      reachable: () => ++checks > tallEnoughAfter,
      scrollTo: (y: number) => void scrolls.push(y),
      wait: (fn: () => void) => void timers.push(fn),
    },
  };
};
const run = (e: ReturnType<typeof env>) => {
  while (e.timers.length > 0) e.timers.shift()!();
};

describe("restoreScroll", () => {
  it("scrolls at once when the page is already tall enough", () => {
    const e = env(0);
    restoreScroll(840, e.api);
    expect(e.scrolls).toEqual([840]);
    expect(e.timers).toHaveLength(0);
  });

  it("waits for the products to arrive, then scrolls once", () => {
    const e = env(3);
    restoreScroll(840, e.api);
    expect(e.scrolls).toEqual([]);
    run(e);
    expect(e.scrolls).toEqual([840]);
    expect(e.checks()).toBe(4);
  });

  it("gives up waiting after a few seconds and scrolls as far as it can", () => {
    const e = env(10_000);
    restoreScroll(840, e.api);
    run(e);
    expect(e.scrolls).toEqual([840]);
    expect(e.checks()).toBeLessThanOrEqual(31);
  });

  it("does not scroll for a position at the top", () => {
    const e = env(0);
    restoreScroll(0, e.api);
    expect(e.scrolls).toEqual([]);
  });

  it("ignores a position that is not a number", () => {
    const e = env(0);
    restoreScroll(Number.NaN, e.api);
    expect(e.scrolls).toEqual([]);
  });
});

describe("restoreScroll in a page", () => {
  it("uses the real timers by default", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    vi.stubGlobal("window", { scrollTo, innerHeight: 800 });
    vi.stubGlobal("document", { documentElement: { scrollHeight: 100 } });
    restoreScroll(500);
    expect(scrollTo).not.toHaveBeenCalled();
    vi.stubGlobal("document", { documentElement: { scrollHeight: 5000 } });
    vi.advanceTimersByTime(150);
    expect(scrollTo).toHaveBeenCalledWith(0, 500);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
