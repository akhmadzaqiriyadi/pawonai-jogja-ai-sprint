"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  mapShoppingItem,
  type BackendShoppingItem,
} from "@/lib/api";
import type { ShoppingItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useShopping(enabled: boolean) {
  const shoppingQuery = useQuery({
    queryKey: PAWON_KEYS.shopping,
    queryFn: () => apiFetch<BackendShoppingItem[]>("/shopping-items"),
    enabled,
  });

  const shopping = useMemo(
    () => (shoppingQuery.data ?? []).map(mapShoppingItem),
    [shoppingQuery.data]
  );

  const syncShoppingMutation = useOptimisticMutation<
    BackendShoppingItem[],
    {
      next: ShoppingItem[];
      deleted: ShoppingItem[];
      created: ShoppingItem[];
      updated: ShoppingItem[];
    }
  >({
    queryKey: PAWON_KEYS.shopping,
    mutationFn: async ({ deleted, created, updated }) => {
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/shopping-items/${d.id}`, { method: "DELETE" })),
        ...created.map((c) =>
          apiFetch("/shopping-items", {
            method: "POST",
            body: JSON.stringify({
              name: c.name,
              qty: c.qty,
              estimatedCost: Math.max(0, Math.round(c.estimatedCost)),
              supplier: c.supplier,
            }),
          })
        ),
        ...updated.map((u) =>
          apiFetch(`/shopping-items/${u.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: u.name,
              qty: u.qty,
              estimatedCost: Math.max(0, Math.round(u.estimatedCost)),
              supplier: u.supplier,
              checked: u.checked,
            }),
          })
        ),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((s) => [s.id, s]));
      const now = new Date().toISOString();
      return next.map((s) => {
        const existing = byId.get(s.id);
        return {
          ...s,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
      });
    },
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal memperbarui daftar belanja",
  });

  const setShopping: React.Dispatch<React.SetStateAction<ShoppingItem[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(shopping) : updater;
        const prevIds = new Set(shopping.map((s) => s.id));
        const nextIds = new Set(next.map((s) => s.id));
        const deleted = shopping.filter((s) => !nextIds.has(s.id));
        const created = next.filter((s) => !prevIds.has(s.id));
        const updated = next.filter((s) => {
          const old = shopping.find((o) => o.id === s.id);
          return (
            old &&
            (old.name !== s.name ||
              old.qty !== s.qty ||
              old.estimatedCost !== s.estimatedCost ||
              old.supplier !== s.supplier ||
              old.checked !== s.checked)
          );
        });
        if (deleted.length + created.length + updated.length > 0) {
          syncShoppingMutation.mutate({ next, deleted, created, updated });
        }
      },
      [shopping, syncShoppingMutation]
    );

  return { shopping, setShopping };
}
