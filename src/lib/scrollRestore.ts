// Scrolls a page to where the shopper was. The products of a list arrive a moment after the page, and scrolling before they are there
// would stop short, so it waits until the page is tall enough, for up to about three seconds, and then scrolls as far as it can.

type ScrollApi = {
  reachable: (y: number) => boolean;
  scrollTo: (y: number) => void;
  wait: (fn: () => void, ms: number) => number;
  cancelWait: (timer: number) => void;
};

const MAX_WAITS = 30;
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
    if (api.reachable(y) || waits >= MAX_WAITS) {
      api.scrollTo(y);
      onRestored();
      return;
    }
    waits += 1;
    timer = api.wait(attempt, WAIT_MS);
  };
  attempt();
  return () => {
    cancelled = true;
    if (timer !== undefined) api.cancelWait(timer);
  };
};
