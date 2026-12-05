"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapSaleRecord,
  type BackendSale,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type { MenuItem, SaleLineItem, SaleRecord } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

function resolveSaleLines(
  lineInputs: { menuId: string; qty: number }[],
  menus: MenuItem[]
): SaleLineItem[] {
  return lineInputs
    .filter((l) => l.qty > 0)
    .map((l) => {
      const menu = menus.find((m) => m.id === l.menuId);
      if (!menu) return null;
      return {
        menuId: menu.id,
        menuName: menu.name,
        qty: l.qty,
        sellPrice: menu.sellPrice,
        hpp: menu.hpp,
      };
    })
    .filter((x): x is SaleLineItem => x !== null);
}

export function useSales(enabled: boolean, menus: MenuItem[]) {
  const salesQuery = useQuery({
    queryKey: PAWON_KEYS.sales,
    queryFn: () => apiFetchList<BackendSale>("/sales?limit=100"),
    enabled,
  });

  const sales = useMemo(
    () => (salesQuery.data ?? []).map(mapSaleRecord),
    [salesQuery.data]
  );

  const dailyRevenue = useMemo(
    () => sales.reduce((acc, s) => acc + s.totalRevenue, 0),
    [sales]
  );
  const dailyNetProfit = useMemo(
    () => sales.reduce((acc, s) => acc + s.totalProfit, 0),
    [sales]
  );

  const createSaleMutation = useOptimisticMutation<
    BackendSale[],
    {
      optimisticSale: BackendSale;
      payload: {
        items: { productId: string; qty: number }[];
        note: string;
        source: "pos" | "ai-chat";
      };
    }
  >({
    queryKey: PAWON_KEYS.sales,
    mutationFn: ({ payload }) =>
      apiFetch<BackendSale>("/sales", {
        method: "POST",
        body: JSON.stringify(
          isDemoMode()
            ? payload
            : { items: payload.items, note: payload.note || undefined }
        ),
      }),
    updater: (old = [], { optimisticSale }) => [optimisticSale, ...old],
    invalidateKeys: [
      PAWON_KEYS.ingredients,
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
      PAWON_KEYS.posSuggest,
    ],
    errorMessage: "Gagal mencatat penjualan",
  });

  const updateSaleMutation = useOptimisticMutation<
    BackendSale[],
    {
      id: string;
      payload: { items: { productId: string; qty: number }[]; note: string };
    }
  >({
    queryKey: PAWON_KEYS.sales,
    mutationFn: ({ id, payload }) =>
      apiFetch<BackendSale>(`/sales/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    updater: (old = [], { id, payload }) => {
      const menuMap = new Map(menus.map((m) => [m.id, m]));
      return old.map((s) => {
        if (s.id !== id) return s;
        const oldItemMap = new Map(s.items.map((it) => [it.productId, it]));
        const nextItems = payload.items.map((it) => {
          const menu = menuMap.get(it.productId);
          const oldIt = oldItemMap.get(it.productId);
          const unitPrice = menu?.sellPrice ?? oldIt?.unitPrice ?? oldIt?.sellPrice ?? 0;
          const unitHpp = menu?.hpp ?? oldIt?.unitHpp ?? oldIt?.hpp ?? 0;
          return {
            productId: it.productId,
            productName: menu?.name || oldIt?.productName || "Menu",
            qty: it.qty,
            unitPrice,
            unitHpp,
            sellPrice: unitPrice,
            hpp: unitHpp,
          };
        });
        const totalRevenue = nextItems.reduce(
          (acc, it) => acc + Math.round(it.unitPrice * it.qty),
          0
        );
        const totalHpp = nextItems.reduce(
          (acc, it) => acc + Math.round(it.unitHpp * it.qty),
          0
        );
        return {
          ...s,
          items: nextItems,
          totalRevenue,
          totalHpp,
          totalProfit: totalRevenue - totalHpp,
          note: payload.note.trim(),
        };
      });
    },
    invalidateKeys: [
      PAWON_KEYS.ingredients,
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
      PAWON_KEYS.posSuggest,
    ],
    errorMessage: "Gagal mengoreksi transaksi kasir",
  });

  const deleteSaleMutation = useOptimisticMutation<BackendSale[], string[]>({
    queryKey: PAWON_KEYS.sales,
    mutationFn: (deletedIds) =>
      Promise.all(deletedIds.map((id) => apiFetch(`/sales/${id}`, { method: "DELETE" }))),
    updater: (old = [], deletedIds) => {
      const dead = new Set(deletedIds);
      return old.filter((s) => !dead.has(s.id));
    },
    invalidateKeys: [
      PAWON_KEYS.logs,
      PAWON_KEYS.ingredients,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
      PAWON_KEYS.posSuggest,
    ],
    errorMessage: "Gagal menghapus transaksi kasir",
  });

  const setSales: React.Dispatch<React.SetStateAction<SaleRecord[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(sales) : updater;
        const nextIds = new Set(next.map((s) => s.id));
        const deletedIds = sales.filter((s) => !nextIds.has(s.id)).map((s) => s.id);
        if (deletedIds.length > 0) {
          deleteSaleMutation.mutate(deletedIds);
        }
      },
      [deleteSaleMutation, sales]
    );

  const recordSale = useCallback(
    (
      lineInputs: { menuId: string; qty: number }[],
      source: "pos" | "ai-chat" = "pos",
      note?: string
    ): SaleRecord | null => {
      const validLines = resolveSaleLines(lineInputs, menus);

      if (validLines.length === 0) return null;

      const totalRevenue = validLines.reduce((acc, l) => acc + l.sellPrice * l.qty, 0);
      const totalHpp = validLines.reduce((acc, l) => acc + l.hpp * l.qty, 0);
      const totalProfit = totalRevenue - totalHpp;
      const tempId = "sale-" + Date.now();
      const now = new Date().toISOString();

      createSaleMutation.mutate({
        optimisticSale: {
          id: tempId,
          items: validLines.map((l) => ({
            productId: l.menuId,
            productName: l.menuName,
            qty: l.qty,
            unitPrice: l.sellPrice,
            unitHpp: l.hpp,
            sellPrice: l.sellPrice,
            hpp: l.hpp,
          })),
          totalRevenue,
          totalHpp,
          totalProfit,
          note: note || "",
          source,
          createdAt: now,
        },
        payload: {
          items: validLines.map((l) => ({ productId: l.menuId, qty: l.qty })),
          note: note || "",
          source,
        },
      });

      return {
        id: tempId,
        items: validLines,
        totalRevenue,
        totalHpp,
        totalProfit,
        note,
        source,
        time: "Baru saja",
        createdAt: now,
      };
    },
    [createSaleMutation, menus]
  );

  const updateSale = useCallback(
    (
      id: string,
      payload: { items: { productId: string; qty: number }[]; note: string }
    ) => updateSaleMutation.mutateAsync({ id, payload }).then(() => undefined),
    [updateSaleMutation]
  );

  return {
    sales,
    setSales,
    recordSale,
    updateSale,
    dailyRevenue,
    dailyNetProfit,
  };
}
