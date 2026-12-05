"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  mapPurchaseRecord,
  type BackendIngredient,
  type BackendPurchase,
} from "@/lib/api";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export interface BackendScanResponse {
  extractedItems: {
    ingredientName: string;
    qty: number;
    unit: string;
    newUnitPrice: number;
  }[];
}

export function usePurchases(
  enabled: boolean,
  backendIngredients: BackendIngredient[]
) {
  const queryClient = useQueryClient();
  const showToast = usePawonUiStore((s) => s.showToast);

  const purchasesQuery = useQuery({
    queryKey: PAWON_KEYS.purchases,
    queryFn: () => apiFetch<BackendPurchase[]>("/purchases"),
    enabled,
  });

  const purchases = useMemo(
    () => (purchasesQuery.data ?? []).map(mapPurchaseRecord),
    [purchasesQuery.data]
  );

  const updatePurchaseMutation = useOptimisticMutation<
    BackendPurchase[],
    {
      id: string;
      payload: {
        rawTranscript: string;
        items: { ingredientId: string; qty: number; unitPrice: number }[];
      };
    }
  >({
    queryKey: PAWON_KEYS.purchases,
    mutationFn: ({ id, payload }) =>
      apiFetch<BackendPurchase>(`/purchases/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    updater: (old = [], { id, payload }) => {
      const ingMap = new Map(backendIngredients.map((i) => [i.id, i]));
      return old.map((p) => {
        if (p.id !== id) return p;
        const oldItemMap = new Map(p.items.map((it) => [it.ingredientId, it]));
        const nextItems = payload.items.map((it) => {
          const ing = ingMap.get(it.ingredientId);
          const oldIt = oldItemMap.get(it.ingredientId);
          const prevPrice = oldIt?.previousUnitPrice ?? ing?.lastUnitPrice ?? it.unitPrice;
          const priceDeltaPct =
            prevPrice > 0
              ? Math.round(((it.unitPrice - prevPrice) / prevPrice) * 1000) / 10
              : 0;
          return {
            ingredientId: it.ingredientId,
            ingredientName: ing?.name || oldIt?.ingredientName || "Bahan",
            unit: ing?.unit || oldIt?.unit || "gram",
            qty: it.qty,
            unitPrice: it.unitPrice,
            previousUnitPrice: prevPrice,
            priceDeltaPct,
          };
        });
        return {
          ...p,
          rawTranscript: payload.rawTranscript.trim(),
          items: nextItems,
          totalSpent: nextItems.reduce(
            (acc, it) => acc + Math.round(it.unitPrice * it.qty),
            0
          ),
        };
      });
    },
    invalidateKeys: [PAWON_KEYS.ingredients, PAWON_KEYS.products, PAWON_KEYS.logs],
    errorMessage: "Gagal mengoreksi nota belanja",
  });

  const deletePurchaseMutation = useOptimisticMutation<BackendPurchase[], string>({
    queryKey: PAWON_KEYS.purchases,
    mutationFn: (id) => apiFetch(`/purchases/${id}`, { method: "DELETE" }),
    updater: (old = [], id) => old.filter((p) => p.id !== id),
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal menghapus riwayat pembelian",
  });

  const scanPurchaseMutation = useMutation({
    mutationFn: (formData: FormData) =>
      apiFetch<BackendScanResponse>("/ai/scan-purchase", {
        method: "POST",
        body: formData,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.ingredients, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.products, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.purchases, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.logs, refetchType: "active" });
    },
  });

  const recordPurchaseMutation = useMutation({
    mutationFn: async (params: {
      existingInputs: { ingredientId: string; qty: number; unitPrice: number }[];
      pendingNew: { name: string; qty: number; unit: string; unitPrice: number }[];
      transcript: string;
    }) => {
      const finalInputs = [...params.existingInputs];
      for (const item of params.pendingNew) {
        const created = await apiFetch<BackendIngredient>("/ingredients", {
          method: "POST",
          body: JSON.stringify({
            name: item.name,
            unit: item.unit,
            currentStock: 0,
            lastUnitPrice: item.unitPrice,
            minThreshold: 2,
            trend: "stabil",
          }),
        });
        finalInputs.push({
          ingredientId: created.id,
          qty: item.qty,
          unitPrice: item.unitPrice,
        });
      }
      return apiFetch("/purchases", {
        method: "POST",
        body: JSON.stringify({
          sourceType: "receipt_photo",
          rawTranscript: params.transcript,
          items: finalInputs,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.ingredients, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.products, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.purchases, refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.logs, refetchType: "active" });
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan belanja ke database");
    },
  });

  const recordPurchaseFromAi = useCallback(
    (items: { name: string; qtyNum: number; unit: string; totalPrice: number }[]) => {
      const updatedNames: string[] = [];
      const priceAlerts: string[] = [];
      const existingInputs: { ingredientId: string; qty: number; unitPrice: number }[] = [];
      const pendingNew: { name: string; qty: number; unit: string; unitPrice: number }[] = [];

      items.forEach((raw) => {
        const clean = raw.name.trim();
        if (!clean || raw.qtyNum <= 0) return;
        const unitPrice = Math.max(0, Math.round(raw.totalPrice / raw.qtyNum));
        const match = backendIngredients.find(
          (i) =>
            i.name.toLowerCase() === clean.toLowerCase() ||
            i.name.toLowerCase().includes(clean.toLowerCase()) ||
            clean.toLowerCase().includes(i.name.toLowerCase())
        );

        if (match) {
          updatedNames.push(`${match.name} (+${raw.qtyNum} ${raw.unit})`);
          if (match.lastUnitPrice > 0 && unitPrice > match.lastUnitPrice * 1.1) {
            const pct = Math.round(
              ((unitPrice - match.lastUnitPrice) / match.lastUnitPrice) * 100
            );
            priceAlerts.push(`${match.name} naik +${pct}%`);
          }
          existingInputs.push({ ingredientId: match.id, qty: raw.qtyNum, unitPrice });
        } else {
          updatedNames.push(`${clean} (+${raw.qtyNum} ${raw.unit})`);
          pendingNew.push({ name: clean, qty: raw.qtyNum, unit: raw.unit || "kg", unitPrice });
        }
      });

      if (existingInputs.length > 0 || pendingNew.length > 0) {
        recordPurchaseMutation.mutate({
          existingInputs,
          pendingNew,
          transcript: updatedNames.join(", "),
        });
      }

      return { updatedNames, priceAlerts };
    },
    [backendIngredients, recordPurchaseMutation]
  );

  const updatePurchase = useCallback(
    (
      id: string,
      payload: {
        rawTranscript: string;
        items: { ingredientId: string; qty: number; unitPrice: number }[];
      }
    ) => updatePurchaseMutation.mutateAsync({ id, payload }).then(() => undefined),
    [updatePurchaseMutation]
  );

  const deletePurchase = useCallback(
    (id: string) => deletePurchaseMutation.mutateAsync(id).then(() => undefined),
    [deletePurchaseMutation]
  );

  const scanPurchase = useCallback(
    (formData: FormData) => scanPurchaseMutation.mutateAsync(formData),
    [scanPurchaseMutation]
  );

  return {
    purchases,
    updatePurchase,
    deletePurchase,
    recordPurchaseFromAi,
    scanPurchase,
    isScanningPurchase: scanPurchaseMutation.isPending,
  };
}
