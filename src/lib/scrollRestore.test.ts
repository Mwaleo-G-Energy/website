import { describe, expect, it, vi } from "vitest";
import { restoreScroll } from "@/lib/scrollRestore";

const env = (readyAfter: number) => {
  let checks = 0;
  let nextTimer = 0;
  const scrolls: number[] = [];
  const timers: { id: number; fn: () => void; cancelled: boolean }[] = [];
  const e = {
    scrolls,
    timers,
    checks: () => checks,
    api: {
      ready: (): "ready" | "empty" | "error" | null => ++checks > readyAfter ? "ready" : null,
      scrollTo: (y: number) => void scrolls.push(y),
      wait: (fn: () => void) => {
        nextTimer += 1;
        const timer = { id: nextTimer, fn, cancelled: false };
        timers.push(timer);
        return nextTimer;
      },
      cancelWait: (handle: number) => {
        const timer = timers.find(({ id }) => id === handle);
        if (timer) timer.cancelled = true;
      },
    },
  };
  return e;
};
const run = (e: ReturnType<typeof env>) => {
  while (e.timers.length > 0) {
    const timer = e.timers.shift()!;
    if (!timer.cancelled) timer.fn();
  }
};

describe("restoreScroll", () => {
  it("scrolls at once when the list is ready", () => {
    const e = env(0);
    restoreScroll(840, e.api);
    expect(e.scrolls).toEqual([840]);
    expect(e.timers).toHaveLength(0);
  });

  it("waits for the list to finish rendering, then scrolls once", () => {
    const e = env(3);
    restoreScroll(840, e.api);
    expect(e.scrolls).toEqual([]);
    run(e);
    expect(e.scrolls).toEqual([840]);
    expect(e.checks()).toBe(4);
  });

  it("stops without scrolling when the list never finishes", () => {
    const e = env(10_000);
    const onRestored = vi.fn();
    restoreScroll(840, e.api, onRestored);
    run(e);
    expect(e.scrolls).toEqual([]);
    expect(e.checks()).toBe(57);
    expect(onRestored).toHaveBeenCalledOnce();
    expect(e.timers).toHaveLength(0);
  });

  it("keeps waiting for a slow list after three seconds", () => {
    const e = env(35);
    restoreScroll(840, e.api);
    run(e);
    expect(e.scrolls).toEqual([840]);
    expect(e.checks()).toBe(36);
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

  it("reports a zero position without scheduling a scroll", () => {
    const e = env(0);
    const onRestored = vi.fn();
    restoreScroll(0, e.api, onRestored);
    expect(onRestored).toHaveBeenCalledOnce();
    expect(e.timers).toHaveLength(0);
    expect(e.scrolls).toEqual([]);
  });

  it("cancels the pending wait without scrolling", () => {
    const e = env(10_000);
    const cancel = restoreScroll(840, e.api);
    cancel();
    run(e);
    expect(e.scrolls).toEqual([]);
  });

  it("reports when the position was restored", () => {
    const e = env(0);
    const onRestored = vi.fn();
    restoreScroll(840, e.api, onRestored);
    expect(onRestored).toHaveBeenCalledOnce();
  });

  it.each(["empty", "error"] as const)("clears a pending restore when the list is %s without scrolling", (state) => {
    const e = env(2);
    const onRestored = vi.fn();
    let checks = 0;
    e.api.ready = () => ++checks > 2 ? state : null;
    restoreScroll(840, e.api, onRestored);
    run(e);
    expect(e.scrolls).toEqual([]);
    expect(onRestored).toHaveBeenCalledOnce();
  });
});

describe("restoreScroll in a page", () => {
  it("uses the real timers by default", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    let productsReady = false;
    vi.stubGlobal("window", { scrollTo, setTimeout, clearTimeout, innerHeight: 800 });
    vi.stubGlobal("document", { querySelector: (selector: string) => selector === "[data-product-list-ready]" && productsReady ? { getAttribute: () => "ready" } : null });
    restoreScroll(500);
    expect(scrollTo).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(scrollTo).not.toHaveBeenCalled();
    productsReady = true;
    vi.advanceTimersByTime(100);
    expect(scrollTo).toHaveBeenCalledWith(0, 500);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for all category sections before restoring a position near the bottom", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    let pending = true;
    vi.stubGlobal("window", { scrollTo, setTimeout, clearTimeout });
    vi.stubGlobal("document", { querySelector: (selector: string) => selector === "[data-product-list-pending]"
      ? pending ? {} : null : { getAttribute: () => "ready" } });
    restoreScroll(3500);
    vi.advanceTimersByTime(300);
    expect(scrollTo).not.toHaveBeenCalled();
    pending = false;
    vi.advanceTimersByTime(100);
    expect(scrollTo).toHaveBeenCalledWith(0, 3500);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
