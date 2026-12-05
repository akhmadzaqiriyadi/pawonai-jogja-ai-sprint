"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapOrderRecord,
  type BackendAiCommandResponse,
  type BackendAiProposal,
  type BackendOrder,
  type BackendParseOrdersResponse,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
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
    queryFn: () => apiFetchList<BackendOrder>("/orders?limit=100"),
    enabled,
  });

  const orders = useMemo(
    () => (ordersQuery.data ?? []).map(mapOrderRecord),
    [ordersQuery.data]
  );

  const parseOrdersMutation = useMutation({
    mutationFn: async (rawText: string): Promise<BackendParseOrdersResponse> => {
      if (isDemoMode()) {
        return apiFetch<BackendParseOrdersResponse>("/ai/parse-orders", {
          method: "POST",
          body: JSON.stringify({ rawText }),
        });
      }

      const aiRes = await apiFetch<BackendAiCommandResponse>("/ai/copilot", {
        method: "POST",
        body: JSON.stringify({
          message: `Catat pesanan WhatsApp berikut: ${rawText}`,
          autoExecute: true,
          history: [],
        }),
      });

      if (!aiRes.executed && aiRes.proposal?.id) {
        await apiFetch<BackendAiProposal>(`/ai/proposals/${aiRes.proposal.id}/accept`, {
          method: "POST",
        });
      } else if (!aiRes.executed && aiRes.items?.length) {
        const matchedItems = aiRes.items
          .map((item) => {
            const product =
              (item.matchedId && menus.find((m) => m.id === item.matchedId)) ||
              menus.find((m) =>
                m.name.toLowerCase().includes(item.name.toLowerCase())
              );
            if (!product) return null;
            return { productId: product.id, qty: Math.max(1, item.qty ?? 1) };
          })
          .filter((x): x is { productId: string; qty: number } => x !== null);

        if (matchedItems.length > 0) {
          await apiFetch<BackendOrder>("/orders", {
            method: "POST",
            body: JSON.stringify({
              customerName: aiRes.customerName || "Pelanggan WA",
              rawText,
              status: "pending",
              items: matchedItems,
            }),
          });
        }
      }

      const items = (aiRes.items ?? []).map((it) => {
        const matched =
          (it.matchedId && menus.find((m) => m.id === it.matchedId)) ||
          menus.find((m) => m.name.toLowerCase().includes(it.name.toLowerCase()));
        const qty = it.qty ?? 1;
        const unitPrice = matched?.sellPrice ?? it.unitPrice ?? 0;
        return {
          productId: matched?.id ?? it.matchedId ?? "",
          productName: matched?.name ?? it.name,
          qty,
          subtotal: it.totalPrice ?? Math.round(unitPrice * qty),
        };
      });

      const totalAmount = items.reduce((acc, it) => acc + it.subtotal, 0);
      const totalEstimatedModal = items.reduce((acc, it) => {
        const hpp = menus.find((m) => m.id === it.productId)?.hpp ?? 0;
        return acc + Math.round(hpp * it.qty);
      }, 0);

      return {
        parserMode: aiRes.parserMode || "gemini",
        parsedOrders:
          items.length > 0
            ? [
                {
                  orderId: aiRes.proposal?.executedEntityId || `ord-${Date.now()}`,
                  customerName: aiRes.customerName || "Pelanggan WA",
                  items,
                  totalAmount,
                },
              ]
            : [],
        totalEstimatedModal,
      };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.orders,
        refetchType: "active",
      });
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.logs,
        refetchType: "active",
      });
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.dashboardSummary,
        refetchType: "active",
      });
    },
  });

  const createOrderMutation = useOptimisticMutation<
    BackendOrder[],
    UpdateOrderInput
  >({
    queryKey: PAWON_KEYS.orders,
    mutationFn: (payload) =>
      apiFetch<BackendOrder>("/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    updater: (old = [], payload) => {
      const menuMap = new Map(menus.map((m) => [m.id, m]));
      const items = payload.items.map((it) => {
        const menu = menuMap.get(it.productId);
        return {
          productId: it.productId,
          productName: menu?.name || "Menu",
          qty: it.qty,
          subtotal: Math.round((menu?.sellPrice ?? 0) * it.qty),
        };
      });
      return [
        {
          id: `temp-ord-${Date.now()}`,
          customerName: payload.customerName,
          rawText: payload.rawText ?? "",
          status: payload.status ?? "pending",
          items,
          totalAmount: items.reduce((acc, i) => acc + i.subtotal, 0),
          createdAt: new Date().toISOString(),
        },
        ...old,
      ];
    },
    invalidateKeys: [PAWON_KEYS.logs, PAWON_KEYS.dashboardSummary, PAWON_KEYS.analytics],
    errorMessage: "Gagal membuat pesanan baru",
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
    invalidateKeys: [PAWON_KEYS.logs, PAWON_KEYS.dashboardSummary, PAWON_KEYS.analytics],
    errorMessage: "Gagal menyimpan perubahan pesanan",
  });

  const updateOrderStatusMutation = useOptimisticMutation<
    BackendOrder[],
    { id: string; status: OrderStatus }
  >({
    queryKey: PAWON_KEYS.orders,
    mutationFn: ({ id, status }) =>
      apiFetch(isDemoMode() ? `/orders/${id}/status` : `/orders/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    updater: (old = [], { id, status }) =>
      old.map((o) => (o.id === id ? { ...o, status } : o)),
    invalidateKeys: [PAWON_KEYS.logs, PAWON_KEYS.dashboardSummary, PAWON_KEYS.analytics],
    errorMessage: "Gagal mengubah status order",
  });

  const deleteOrderMutation = useOptimisticMutation<BackendOrder[], string>({
    queryKey: PAWON_KEYS.orders,
    mutationFn: (id) => apiFetch(`/orders/${id}`, { method: "DELETE" }),
    updater: (old = [], id) => old.filter((o) => o.id !== id),
    invalidateKeys: [PAWON_KEYS.logs, PAWON_KEYS.dashboardSummary, PAWON_KEYS.analytics],
    errorMessage: "Gagal menghapus order",
  });

  const parseOrdersFromAi = useCallback(
    (rawText: string) => parseOrdersMutation.mutateAsync(rawText),
    [parseOrdersMutation]
  );

  const createOrder = useCallback(
    (payload: UpdateOrderInput) =>
      createOrderMutation.mutateAsync(payload).then(() => undefined),
    [createOrderMutation]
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
    createOrder,
    updateOrder,
    updateOrderStatus,
    deleteOrder,
  };
}
