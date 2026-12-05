// Scrolls a page to where the shopper was. The products arrive after the rest of the page, so it waits until product cards render and
// the list reports completion. ShopPlaceKeeper cancels the wait when the shopper interacts or leaves.

type ScrollApi = {
  ready: () => "ready" | "empty" | "error" | null;
  scrollTo: (y: number) => void;
  wait: (fn: () => void, ms: number) => number;
  cancelWait: (timer: number) => void;
};

const WAIT_MS = 100;
const MAX_WAITS = 57;

const inBrowser = (): ScrollApi => ({
  ready: () => {
    if (document.querySelector("[data-product-list-pending]")) return null;
    const state = document.querySelector("[data-product-list-ready]")?.getAttribute("data-product-list-ready");
    return state === "ready" || state === "empty" || state === "error" ? state : null;
  },
  scrollTo: (y) => window.scrollTo(0, y),
  wait: (fn, ms) => window.setTimeout(fn, ms),
  cancelWait: (timer) => window.clearTimeout(timer),
});

export const restoreScroll = (
  y: number,
  api: ScrollApi = inBrowser(),
  onRestored: () => void = () => undefined
): (() => void) => {
  if (!Number.isFinite(y) || y <= 0) {
    onRestored();
    return () => undefined;
  }
  let waits = 0;
  let cancelled = false;
  let timer: number | undefined;
  const attempt = () => {
    if (cancelled) return;
    const state = api.ready();
    if (state) {
      if (state === "ready") api.scrollTo(y);
      onRestored();
      return;
    }
    waits += 1;
    if (waits >= MAX_WAITS) {
      onRestored();
      return;
    }
    timer = api.wait(attempt, waits <= 30 ? WAIT_MS : 1000);
  };
  attempt();
  return () => {
    cancelled = true;
    if (timer !== undefined) api.cancelWait(timer);
  };
};
