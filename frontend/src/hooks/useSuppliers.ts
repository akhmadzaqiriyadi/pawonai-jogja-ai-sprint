"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapSupplier,
  type BackendSupplier,
} from "@/lib/api";
import type { SupplierItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useSuppliers(enabled: boolean) {
  const suppliersQuery = useQuery({
    queryKey: PAWON_KEYS.suppliers,
    queryFn: () => apiFetchList<BackendSupplier>("/suppliers?limit=100"),
    enabled,
  });

  const suppliers = useMemo(
    () => (suppliersQuery.data ?? []).map(mapSupplier),
    [suppliersQuery.data]
  );

  const syncSuppliersMutation = useOptimisticMutation<
    BackendSupplier[],
    {
      next: SupplierItem[];
      deleted: SupplierItem[];
      created: SupplierItem[];
      updated: SupplierItem[];
    }
  >({
    queryKey: PAWON_KEYS.suppliers,
    mutationFn: async ({ deleted, created, updated }) => {
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/suppliers/${d.id}`, { method: "DELETE" })),
        ...created.map((c) =>
          apiFetch("/suppliers", {
            method: "POST",
            body: JSON.stringify({
              name: c.name,
              marketLocation: c.market,
              phone: c.phone,
              notes: c.category,
            }),
          })
        ),
        ...updated.map((u) =>
          apiFetch(`/suppliers/${u.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: u.name,
              marketLocation: u.market,
              phone: u.phone,
              notes: u.category,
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
          marketLocation: s.market,
          notes: s.category,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
      });
    },
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal sinkron supplier",
  });

  const setSuppliers: React.Dispatch<React.SetStateAction<SupplierItem[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(suppliers) : updater;
        const prevIds = new Set(suppliers.map((s) => s.id));
        const nextIds = new Set(next.map((s) => s.id));
        const deleted = suppliers.filter((s) => !nextIds.has(s.id));
        const created = next.filter((s) => !prevIds.has(s.id));
        const updated = next.filter((s) => {
          const old = suppliers.find((o) => o.id === s.id);
          return (
            old &&
            (old.name !== s.name ||
              old.category !== s.category ||
              old.market !== s.market ||
              old.phone !== s.phone)
          );
        });
        if (deleted.length + created.length + updated.length > 0) {
          syncSuppliersMutation.mutate({ next, deleted, created, updated });
        }
      },
      [suppliers, syncSuppliersMutation]
    );

  return { suppliers, setSuppliers };
}
