"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapShoppingItem,
  parseQtyNumber,
  type BackendShoppingItem,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type { ShoppingItem, SupplierItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useShopping(enabled: boolean, suppliers: SupplierItem[] = []) {
  const shoppingQuery = useQuery({
    queryKey: PAWON_KEYS.shopping,
    queryFn: () => apiFetchList<BackendShoppingItem>("/shopping-items?limit=100"),
    enabled,
  });

  const shopping = useMemo(
    () => (shoppingQuery.data ?? []).map(mapShoppingItem),
    [shoppingQuery.data]
  );

  const resolveSupplierId = useCallback(
    (name: string) =>
      suppliers.find(
        (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase()
      )?.id ?? null,
    [suppliers]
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
        ...created.map((c) => {
          if (isDemoMode()) {
            return apiFetch("/shopping-items", {
              method: "POST",
              body: JSON.stringify({
                name: c.name,
                qty: c.qty,
                estimatedCost: Math.max(0, Math.round(c.estimatedCost)),
                supplier: c.supplier,
              }),
            });
          }
          const { qty, unit } = parseQtyNumber(c.qty);
          return apiFetch("/shopping-items", {
            method: "POST",
            body: JSON.stringify({
              name: c.name,
              qtyAmount: qty,
              unit,
              estimatedCost: Math.max(0, Math.round(c.estimatedCost)),
              supplierId: resolveSupplierId(c.supplier),
              isChecked: c.checked,
              notes: c.supplier,
            }),
          });
        }),
        ...updated.map((u) => {
          if (isDemoMode()) {
            return apiFetch(`/shopping-items/${u.id}`, {
              method: "PATCH",
              body: JSON.stringify({
                name: u.name,
                qty: u.qty,
                estimatedCost: Math.max(0, Math.round(u.estimatedCost)),
                supplier: u.supplier,
                checked: u.checked,
              }),
            });
          }
          const { qty, unit } = parseQtyNumber(u.qty);
          return apiFetch(`/shopping-items/${u.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: u.name,
              qtyAmount: qty,
              unit,
              estimatedCost: Math.max(0, Math.round(u.estimatedCost)),
              supplierId: resolveSupplierId(u.supplier),
              isChecked: u.checked,
              notes: u.supplier,
            }),
          });
        }),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((s) => [s.id, s]));
      const now = new Date().toISOString();
      return next.map((s) => {
        const existing = byId.get(s.id);
        const { qty, unit } = parseQtyNumber(s.qty);
        return {
          ...s,
          qtyAmount: qty,
          unit,
          supplierName: s.supplier,
          isChecked: s.checked,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
      });
    },
    invalidateKeys: [PAWON_KEYS.logs, PAWON_KEYS.dashboardSummary],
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
