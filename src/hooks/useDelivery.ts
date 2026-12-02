"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deliveryLineName, type DeliveryArea } from "@/lib/delivery";
import { DeliveryAreaRequiredError, DeliverySelectionError, DeliveryUnavailableError, loadDeliveryOptions } from "@/lib/deliveryClient";

type State = { enabled: boolean; areas: DeliveryArea[]; loaded: boolean; refreshing: boolean; requiresAreaChoice: boolean; unavailable: boolean };

// The delivery areas offered by the shop, and the two cart actions: set an area and clear it. When inactive, the hook does not fetch rates.
// When the server says delivery fees are off, `enabled` stays false and the cart page works as it always did.
// When the shop could not add a fee (`unavailable`), the cart page lets the shopper check out anyway.
const useDelivery = (freshRates = false, active = true) => {
  const [state, setState] = useState<State>({ enabled: false, areas: [], loaded: false, refreshing: false, requiresAreaChoice: false, unavailable: false });
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (active) setState((s) => ({ ...s, refreshing: true }));
    const options = active ? await loadDeliveryOptions(fetch, true) : { enabled: false, areas: [] };
    if (currentRequest === requestId.current) {
      setState((s) => ({ ...s, ...options, loaded: true, refreshing: false, requiresAreaChoice: false }));
    }
    return options;
  }, [active]);

  useEffect(() => {
    if (!active) {
      setState((s) => ({ ...s, loaded: true, refreshing: false }));
      return;
    }
    const currentRequest = ++requestId.current;
    let live = true;
    loadDeliveryOptions(fetch, freshRates).then((options) => {
      if (live && currentRequest === requestId.current) setState((s) => ({ ...s, ...options, loaded: true, refreshing: false, requiresAreaChoice: false }));
    });
    return () => {
      live = false;
    };
  }, [active, freshRates]);

  const updateAreas = useCallback((areas: DeliveryArea[]) => {
    requestId.current += 1;
    setState((s) => ({ ...s, enabled: true, areas, loaded: true, refreshing: false, requiresAreaChoice: true, unavailable: false }));
  }, []);

  // Saves the chosen area on the shopper's cart. Throws a message the shopper can read when it fails.
  const choose = useCallback(async (area: DeliveryArea): Promise<void> => {
    requestId.current += 1;
    setState((s) => ({ ...s, refreshing: false }));
    let response: Response;
    try {
      response = await fetch("/api/delivery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ areaId: area.id, areaName: deliveryLineName(area) }),
      });
    } catch {
      setState((s) => ({ ...s, unavailable: true, requiresAreaChoice: false }));
      throw new DeliveryUnavailableError("We could not reach the shop to add the delivery fee.");
    }
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      if (json.unavailable || response.status >= 500) {
        setState((s) => ({ ...s, unavailable: true, requiresAreaChoice: false }));
        throw new DeliveryUnavailableError(json.error ?? "We could not save that. Please try again.");
      }
      if (response.status === 404 && Array.isArray(json.areas) && json.areas.length > 0) {
        updateAreas(json.areas);
        throw new DeliveryAreaRequiredError(json.error ?? "Choose a current delivery area before checking out.", json.areas);
      }
      throw new DeliverySelectionError(json.error ?? "We could not save that. Please try again.");
    }
    setState((s) => ({ ...s, unavailable: false, requiresAreaChoice: false }));
  }, [updateAreas]);

  // Used when a fee was reported as added but never showed up in the cart.
  const markUnavailable = useCallback(() => setState((s) => ({ ...s, unavailable: true, requiresAreaChoice: false })), []);

  const clear = useCallback(async (): Promise<void> => {
    await fetch("/api/delivery", { method: "DELETE" }).catch(() => {});
  }, []);

  return { ...state, choose, clear, markUnavailable, refresh, updateAreas };
};

export default useDelivery;
