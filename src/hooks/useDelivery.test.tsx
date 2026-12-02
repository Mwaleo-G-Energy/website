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

const Harness = ({ active, freshRates = true }: { active: boolean; freshRates?: boolean }) => {
  current = useDelivery(freshRates, active);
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
    loadDeliveryOptions.mockResolvedValueOnce({ enabled: false, areas: [] });
    await act(async () => root.render(<Harness active freshRates={false} />));
    expect(loadDeliveryOptions).toHaveBeenNthCalledWith(1, fetch, false);
    expect(current?.enabled).toBe(false);
    loadDeliveryOptions.mockResolvedValueOnce({ enabled: true, areas: [{ id: "area-2" }] });
    await act(async () => { await current?.refresh(); });
    expect(loadDeliveryOptions).toHaveBeenNthCalledWith(2, fetch, true);
    expect(current?.loaded).toBe(true);
    expect(current?.enabled).toBe(true);
    expect(current?.areas).toEqual([{ id: "area-2" }]);
  });

  it("keeps the latest settings when older concurrent refreshes finish later", async () => {
    await act(async () => root.render(<Harness active freshRates={false} />));
    let resolveOld!: (options: { enabled: boolean; areas: { id: string }[] }) => void;
    let resolveNew!: (options: { enabled: boolean; areas: { id: string }[] }) => void;
    loadDeliveryOptions
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNew = resolve; }));

    let oldRefresh!: Promise<unknown>;
    let newRefresh!: Promise<unknown>;
    await act(async () => {
      oldRefresh = current!.refresh();
      newRefresh = current!.refresh();
    });
    expect(current?.refreshing).toBe(true);

    await act(async () => {
      resolveNew({ enabled: false, areas: [] });
      await newRefresh;
    });
    expect(current?.enabled).toBe(false);
    expect(current?.refreshing).toBe(false);

    await act(async () => {
      resolveOld({ enabled: true, areas: [{ id: "stale" }] });
      await oldRefresh;
    });
    expect(current?.enabled).toBe(false);
    expect(current?.areas).toEqual([]);
    expect(current?.refreshing).toBe(false);
  });

  it("requires an explicit area choice after checkout returns fresh options", async () => {
    await act(async () => root.render(<Harness active />));
    await act(async () => current?.updateAreas([{ id: "current-area", place: "CBD", road: "", price: 450 }]));
    expect(current?.requiresAreaChoice).toBe(true);
    expect(current?.areas).toEqual([{ id: "current-area", place: "CBD", road: "", price: 450 }]);
  });

  it("does not let an older rate request replace areas returned by a picker", async () => {
    await act(async () => root.render(<Harness active freshRates={false} />));
    let resolvePending!: (options: { enabled: boolean; areas: { id: string }[] }) => void;
    loadDeliveryOptions.mockImplementationOnce(() => new Promise((resolve) => { resolvePending = resolve; }));
    let pending!: Promise<unknown>;
    await act(async () => { pending = current!.refresh(); });
    await act(async () => current?.updateAreas([{ id: "new-area", place: "CBD", road: "", price: 450 }]));
    await act(async () => {
      resolvePending({ enabled: true, areas: [{ id: "stale-area" }] });
      await pending;
    });

    expect(current?.areas).toEqual([{ id: "new-area", place: "CBD", road: "", price: 450 }]);
    expect(current?.requiresAreaChoice).toBe(true);
  });
});
