// Scrolls a page to where the shopper was. The products arrive after the rest of the page, so it waits until product cards render and
// the saved position is reachable. ShopPlaceKeeper cancels the wait when the shopper interacts or leaves.

type ScrollApi = {
  reachable: (y: number) => boolean;
  scrollTo: (y: number) => void;
  wait: (fn: () => void, ms: number) => number;
  cancelWait: (timer: number) => void;
};

const WAIT_MS = 100;

const inBrowser = (): ScrollApi => ({
  reachable: (y) => Boolean(document.querySelector("a[data-product-link]")) && document.documentElement.scrollHeight - window.innerHeight >= y,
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
    if (api.reachable(y)) {
      api.scrollTo(y);
      onRestored();
      return;
    }
    waits += 1;
    timer = api.wait(attempt, waits <= 30 ? WAIT_MS : 1000);
  };
  attempt();
  return () => {
    cancelled = true;
    if (timer !== undefined) api.cancelWait(timer);
  };
};
