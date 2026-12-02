// @vitest-environment jsdom

import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadDeliveryOptions } = vi.hoisted(() => ({ loadDeliveryOptions: vi.fn() }));
vi.mock("@/lib/deliveryClient", () => ({
  DeliveryAreaRequiredError: class DeliveryAreaRequiredError extends Error {},
  DeliverySelectionError: class DeliverySelectionError extends Error {},
  DeliveryUnavailableError: class DeliveryUnavailableError extends Error {},
  loadDeliveryOptions,
}));

import useDelivery from "@/hooks/useDelivery";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let current: ReturnType<typeof useDelivery> | undefined;

const Harness = ({ active }: { active: boolean }) => {
  current = useDelivery(true, active);
  return null;
};

beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
  current = undefined;
  loadDeliveryOptions.mockReset();
  loadDeliveryOptions.mockResolvedValue({ enabled: true, areas: [{ id: "area-1" }], unavailable: false });
});

afterEach(async () => {
  await act(async () => root.unmount());
});

describe("useDelivery", () => {
  it("marks delivery settings loaded without requesting rates when inactive", async () => {
    await act(async () => root.render(<Harness active={false} />));
    expect(loadDeliveryOptions).not.toHaveBeenCalled();
    expect(current?.loaded).toBe(true);
    expect(current?.enabled).toBe(false);
  });

  it("loads rates and exposes the returned delivery areas when active", async () => {
    await act(async () => root.render(<Harness active />));
    expect(loadDeliveryOptions).toHaveBeenCalledWith(fetch, true);
    expect(current?.loaded).toBe(true);
    expect(current?.enabled).toBe(true);
    expect(current?.areas).toEqual([{ id: "area-1" }]);
  });

  it("refreshes rates after a checkout lookup recovers", async () => {
    await act(async () => root.render(<Harness active />));
    loadDeliveryOptions.mockResolvedValueOnce({ enabled: true, areas: [{ id: "area-2" }] });
    await act(async () => { await current?.refresh(); });
    expect(current?.loaded).toBe(true);
    expect(current?.enabled).toBe(true);
    expect(current?.areas).toEqual([{ id: "area-2" }]);
  });
});
