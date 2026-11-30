// Whether the floating chat icon would sit on top of a quote button the shopper may want to tap.

export type Box = { left: number; top: number; right: number; bottom: number };

// True when the boxes overlap, or come within `gap` pixels of each other.
export const boxesOverlap = (a: Box, b: Box, gap = 8): boolean =>
  a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;

// The icon hides while the page scrolls. Once still, it also steps aside when it would cover a quote button.
export const fabShouldHide = (scrolling: boolean, fab: Box | null, quoteButtons: Box[]): boolean =>
  scrolling || (fab !== null && quoteButtons.some((button) => boxesOverlap(fab, button)));
