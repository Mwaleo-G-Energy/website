import { create } from "zustand";

type SearchState = {
  open: boolean;
  openSearch: () => void;
  closeSearch: (options?: { restoreFocus?: boolean }) => void;
};

// The search box registers how to focus its field. Opening calls it straight away, inside the tap that opened the box, because
// phones only raise the keyboard for a field focused during the tap itself.
let focusField: (() => void) | null = null;
// Where focus was before the box opened, so closing it puts the shopper back where they were.
let returnTo: { focus?: (options?: FocusOptions) => void } | null = null;

export const registerSearchField = (focus: () => void): (() => void) => {
  focusField = focus;
  return () => {
    if (focusField === focus) focusField = null;
  };
};

export const useSearchStore = create<SearchState>((set, get) => ({
  open: false,
  openSearch: () => {
    if (!get().open && typeof document !== "undefined") returnTo = document.activeElement as typeof returnTo;
    focusField?.();
    set({ open: true });
  },
  closeSearch: ({ restoreFocus = true } = {}) => {
    if (!get().open) return;
    set({ open: false });
    const target = returnTo;
    returnTo = null;
    if (restoreFocus) target?.focus?.({ preventScroll: true });
  },
}));
