// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerSearchField, useSearchStore } from "@/hooks/useSearchStore";

beforeEach(() => useSearchStore.setState({ open: false }));

describe("useSearchStore", () => {
  it("focuses the field inside the same call that opens the box, so phones raise the keyboard", () => {
    const order: string[] = [];
    const stop = registerSearchField(() => order.push(`focus while open=${useSearchStore.getState().open}`));
    useSearchStore.getState().openSearch();
    expect(order).toEqual(["focus while open=false"]);
    expect(useSearchStore.getState().open).toBe(true);
    stop();
  });

  it("puts focus back where it was on closing, unless the shopper went to another page", () => {
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    const focus = vi.spyOn(button, "focus");
    useSearchStore.getState().openSearch();
    useSearchStore.getState().closeSearch();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(useSearchStore.getState().open).toBe(false);

    button.focus();
    focus.mockClear();
    useSearchStore.getState().openSearch();
    useSearchStore.getState().closeSearch({ restoreFocus: false });
    expect(focus).not.toHaveBeenCalled();
    button.remove();
  });

  it("forgets a field once it is gone", () => {
    const field = vi.fn();
    registerSearchField(field)();
    useSearchStore.getState().openSearch();
    expect(field).not.toHaveBeenCalled();
  });
});
