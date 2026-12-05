"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  mapOrderRecord,
  type BackendOrder,
  type BackendParseOrdersResponse,
} from "@/lib/api";
import type { MenuItem, OrderStatus } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export interface UpdateOrderInput {
  customerName: string;
  rawText?: string;
  status?: OrderStatus;
  items: { productId: string; qty: number }[];
}

export function useOrders(enabled: boolean, menus: MenuItem[] = []) {
  const queryClient = useQueryClient();

  const ordersQuery = useQuery({
    queryKey: PAWON_KEYS.orders,
    queryFn: () => apiFetch<BackendOrder[]>("/orders"),
    enabled,
  });

  const orders = useMemo(
    () => (ordersQuery.data ?? []).map(mapOrderRecord),
    [ordersQuery.data]
  );

  const parseOrdersMutation = useMutation({
    mutationFn: (rawText: string) =>
      apiFetch<BackendParseOrdersResponse>("/ai/parse-orders", {
        method: "POST",
        body: JSON.stringify({ rawText }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.orders,
        refetchType: "active",
      });
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.logs,
        refetchType: "active",
      });
    },
  });

  const updateOrderMutation = useOptimisticMutation<
    BackendOrder[],
    { id: string; payload: UpdateOrderInput }
  >({
    queryKey: PAWON_KEYS.orders,
    mutationFn: ({ id, payload }) =>
      apiFetch<BackendOrder>(`/orders/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    updater: (old = [], { id, payload }) => {
      const menuMap = new Map(menus.map((m) => [m.id, m]));
      return old.map((o) => {
        if (o.id !== id) return o;
        const oldItemMap = new Map(o.items.map((it) => [it.productId, it]));
        const nextItems = payload.items.map((it) => {
          const menu = menuMap.get(it.productId);
          const oldIt = oldItemMap.get(it.productId);
          const unitPrice = menu
            ? menu.sellPrice
            : oldIt && oldIt.qty > 0
              ? Math.round(oldIt.subtotal / oldIt.qty)
              : 0;
          return {
            productId: it.productId,
            productName: menu?.name || oldIt?.productName || "Menu",
            qty: it.qty,
            subtotal: Math.round(unitPrice * it.qty),
          };
        });
        return {
          ...o,
          customerName: payload.customerName.trim(),
          rawText: payload.rawText !== undefined ? payload.rawText.trim() : o.rawText,
          status: payload.status ?? o.status,
          items: nextItems,
          totalAmount: nextItems.reduce((acc, it) => acc + it.subtotal, 0),
        };
      });
    },
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal menyimpan perubahan pesanan",
  });

  const updateOrderStatusMutation = useOptimisticMutation<
    BackendOrder[],
    { id: string; status: OrderStatus }
  >({
    queryKey: PAWON_KEYS.orders,
    mutationFn: ({ id, status }) =>
      apiFetch(`/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    updater: (old = [], { id, status }) =>
      old.map((o) => (o.id === id ? { ...o, status } : o)),
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal mengubah status order",
  });

  const deleteOrderMutation = useOptimisticMutation<BackendOrder[], string>({
    queryKey: PAWON_KEYS.orders,
    mutationFn: (id) => apiFetch(`/orders/${id}`, { method: "DELETE" }),
    updater: (old = [], id) => old.filter((o) => o.id !== id),
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal menghapus order",
  });

  const parseOrdersFromAi = useCallback(
    (rawText: string) => parseOrdersMutation.mutateAsync(rawText),
    [parseOrdersMutation]
  );

  const updateOrder = useCallback(
    (id: string, payload: UpdateOrderInput) =>
      updateOrderMutation.mutateAsync({ id, payload }).then(() => undefined),
    [updateOrderMutation]
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderStatus) =>
      updateOrderStatusMutation.mutateAsync({ id, status }).then(() => undefined),
    [updateOrderStatusMutation]
  );

  const deleteOrder = useCallback(
    (id: string) => deleteOrderMutation.mutateAsync(id).then(() => undefined),
    [deleteOrderMutation]
  );

  return {
    orders,
    isParsingOrders: parseOrdersMutation.isPending,
    parseOrdersFromAi,
    updateOrder,
    updateOrderStatus,
    deleteOrder,
  };
}
