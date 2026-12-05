"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapIngredientToMaster,
  mapIngredientToStock,
  type BackendIngredient,
} from "@/lib/api";
import type { MasterIngredient, StockItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useIngredients(enabled: boolean) {
  const ingredientsQuery = useQuery({
    queryKey: PAWON_KEYS.ingredients,
    queryFn: () => apiFetchList<BackendIngredient>("/ingredients?limit=100"),
    enabled,
  });

  const backendIngredients = useMemo(
    () => ingredientsQuery.data ?? [],
    [ingredientsQuery.data]
  );
  const masterIngredients = useMemo(
    () => backendIngredients.map(mapIngredientToMaster),
    [backendIngredients]
  );
  const stocks = useMemo(
    () => backendIngredients.map(mapIngredientToStock),
    [backendIngredients]
  );

  const syncMasterMutation = useOptimisticMutation<
    BackendIngredient[],
    {
      next: MasterIngredient[];
      deleted: MasterIngredient[];
      created: MasterIngredient[];
      updated: MasterIngredient[];
    }
  >({
    queryKey: PAWON_KEYS.ingredients,
    mutationFn: async ({ deleted, created, updated }) => {
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/ingredients/${d.id}`, { method: "DELETE" })),
        ...created.map((c) =>
          apiFetch("/ingredients", {
            method: "POST",
            body: JSON.stringify({
              name: c.name,
              unit: c.unit,
              currentStock: 0,
              lastUnitPrice: Math.max(0, Math.round(c.pricePerUnit)),
              minThreshold: 200,
            }),
          })
        ),
        ...updated.map((u) =>
          apiFetch(`/ingredients/${u.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: u.name,
              unit: u.unit,
              lastUnitPrice: Math.max(0, Math.round(u.pricePerUnit)),
            }),
          })
        ),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((i) => [i.id, i]));
      const now = new Date().toISOString();
      return next.map((m) => {
        const existing = byId.get(m.id);
        return existing
          ? {
              ...existing,
              name: m.name,
              unit: m.unit,
              lastUnitPrice: m.pricePerUnit,
              trend: m.trend,
              updatedAt: now,
            }
          : {
              id: m.id,
              name: m.name,
              unit: m.unit,
              currentStock: 0,
              lastUnitPrice: m.pricePerUnit,
              minThreshold: 200,
              trend: m.trend,
              createdAt: now,
              updatedAt: now,
            };
      });
    },
    invalidateKeys: [
      PAWON_KEYS.products,
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
    ],
    errorMessage: "Gagal sinkron bahan baku",
  });

  const syncStockMutation = useOptimisticMutation<
    BackendIngredient[],
    {
      next: StockItem[];
      deleted: StockItem[];
      created: StockItem[];
      updated: StockItem[];
    }
  >({
    queryKey: PAWON_KEYS.ingredients,
    mutationFn: async ({ deleted, created, updated }) => {
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/ingredients/${d.id}`, { method: "DELETE" })),
        ...created.map((c) =>
          apiFetch("/ingredients", {
            method: "POST",
            body: JSON.stringify({
              name: c.name,
              unit: c.unit,
              currentStock: c.qtyNum,
              lastUnitPrice: 0,
              minThreshold: c.minThreshold,
            }),
          })
        ),
        ...updated.map((u) =>
          apiFetch(`/ingredients/${u.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: u.name,
              unit: u.unit,
              currentStock: u.qtyNum,
              minThreshold: u.minThreshold,
            }),
          })
        ),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((i) => [i.id, i]));
      const now = new Date().toISOString();
      return next.map((s) => {
        const existing = byId.get(s.id);
        return existing
          ? {
              ...existing,
              name: s.name,
              unit: s.unit,
              currentStock: s.qtyNum,
              minThreshold: s.minThreshold,
              updatedAt: now,
            }
          : {
              id: s.id,
              name: s.name,
              unit: s.unit,
              currentStock: s.qtyNum,
              lastUnitPrice: 0,
              minThreshold: s.minThreshold,
              trend: "stabil",
              createdAt: now,
              updatedAt: now,
            };
      });
    },
    invalidateKeys: [
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
    ],
    errorMessage: "Gagal memperbarui stok",
  });

  const setMasterIngredients: React.Dispatch<React.SetStateAction<MasterIngredient[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(masterIngredients) : updater;
        const prevIds = new Set(masterIngredients.map((i) => i.id));
        const nextIds = new Set(next.map((i) => i.id));
        const deleted = masterIngredients.filter((i) => !nextIds.has(i.id));
        const created = next.filter((i) => !prevIds.has(i.id));
        const updated = next.filter((i) => {
          const old = masterIngredients.find((o) => o.id === i.id);
          return (
            old &&
            (old.name !== i.name ||
              old.unit !== i.unit ||
              old.pricePerUnit !== i.pricePerUnit ||
              old.trend !== i.trend)
          );
        });
        if (deleted.length + created.length + updated.length > 0) {
          syncMasterMutation.mutate({ next, deleted, created, updated });
        }
      },
      [masterIngredients, syncMasterMutation]
    );

  const setStocks: React.Dispatch<React.SetStateAction<StockItem[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(stocks) : updater;
        const prevIds = new Set(stocks.map((s) => s.id));
        const nextIds = new Set(next.map((s) => s.id));
        const deleted = stocks.filter((s) => !nextIds.has(s.id));
        const created = next.filter((s) => !prevIds.has(s.id));
        const updated = next.filter((s) => {
          const old = stocks.find((o) => o.id === s.id);
          return (
            old &&
            (old.name !== s.name ||
              old.unit !== s.unit ||
              old.qtyNum !== s.qtyNum ||
              old.minThreshold !== s.minThreshold)
          );
        });
        if (deleted.length + created.length + updated.length > 0) {
          syncStockMutation.mutate({ next, deleted, created, updated });
        }
      },
      [stocks, syncStockMutation]
    );

  return {
    backendIngredients,
    masterIngredients,
    stocks,
    setMasterIngredients,
    setStocks,
  };
}
