// Scrolls a page to where the shopper was. The products of a list arrive a moment after the page, and scrolling before they are there
// would stop short, so it waits until the page is tall enough, for up to about three seconds, and then scrolls as far as it can.

type ScrollApi = {
  reachable: (y: number) => boolean;
  scrollTo: (y: number) => void;
  wait: (fn: () => void, ms: number) => void;
};

const MAX_WAITS = 30;
const WAIT_MS = 100;

const inBrowser = (): ScrollApi => ({
  reachable: (y) => document.documentElement.scrollHeight - window.innerHeight >= y,
  scrollTo: (y) => window.scrollTo(0, y),
  wait: (fn, ms) => void setTimeout(fn, ms),
});

export const restoreScroll = (y: number, api: ScrollApi = inBrowser()): void => {
  if (!Number.isFinite(y) || y <= 0) return;
  let waits = 0;
  const attempt = () => {
    if (api.reachable(y) || waits >= MAX_WAITS) {
      api.scrollTo(y);
      return;
    }
    waits += 1;
    api.wait(attempt, WAIT_MS);
  };
  attempt();
};
