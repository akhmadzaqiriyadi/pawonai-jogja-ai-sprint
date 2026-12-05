"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  mapIngredientToStock,
  mapOrderRecord,
  mapProductToMenu,
  mapPurchaseRecord,
  mapSaleRecord,
  mapShoppingItem,
  mapSupplier,
  type BackendIngredient,
  type BackendOrder,
  type BackendProduct,
  type BackendPurchase,
  type BackendSale,
  type BackendShoppingItem,
  type BackendSupplier,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type {
  MenuItem,
  OrderRecord,
  PurchaseRecord,
  SaleRecord,
  ShoppingItem,
  StockItem,
  SupplierItem,
} from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";

export function useProductDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: MenuItem
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.productDetail(id || ""),
    queryFn: () => apiFetch<BackendProduct>(`/products/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const menu = useMemo(
    () => (query.data ? mapProductToMenu(query.data) : fallback),
    [fallback, query.data]
  );

  return { menu, isLoading: query.isLoading && !menu };
}

export function useSupplierDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: SupplierItem
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.supplierDetail(id || ""),
    queryFn: () => apiFetch<BackendSupplier>(`/suppliers/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const supplier = useMemo(
    () => (query.data ? mapSupplier(query.data) : fallback),
    [fallback, query.data]
  );

  return { supplier, isLoading: query.isLoading && !supplier };
}

export function useIngredientDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: StockItem
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.ingredientDetail(id || ""),
    queryFn: () => apiFetch<BackendIngredient>(`/ingredients/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const ingredient = useMemo(
    () => (query.data ? mapIngredientToStock(query.data) : fallback),
    [fallback, query.data]
  );

  return { ingredient, isLoading: query.isLoading && !ingredient };
}

export function useOrderDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: OrderRecord
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.orderDetail(id || ""),
    queryFn: () => apiFetch<BackendOrder>(`/orders/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const order = useMemo(
    () => (query.data ? mapOrderRecord(query.data) : fallback),
    [fallback, query.data]
  );

  return { order, isLoading: query.isLoading && !order };
}

export function usePurchaseDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: PurchaseRecord
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.purchaseDetail(id || ""),
    queryFn: () => apiFetch<BackendPurchase>(`/purchases/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const purchase = useMemo(
    () => (query.data ? mapPurchaseRecord(query.data) : fallback),
    [fallback, query.data]
  );

  return { purchase, isLoading: query.isLoading && !purchase };
}

export function useSaleDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: SaleRecord
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.saleDetail(id || ""),
    queryFn: () => apiFetch<BackendSale>(`/sales/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const sale = useMemo(
    () => (query.data ? mapSaleRecord(query.data) : fallback),
    [fallback, query.data]
  );

  return { sale, isLoading: query.isLoading && !sale };
}

export function useShoppingItemDetail(
  id: string | undefined,
  enabled: boolean,
  fallback?: ShoppingItem
) {
  const demo = isDemoMode();
  const query = useQuery({
    queryKey: PAWON_KEYS.shoppingDetail(id || ""),
    queryFn: () => apiFetch<BackendShoppingItem>(`/shopping-items/${id}`),
    enabled: enabled && Boolean(id) && !demo,
  });

  const shoppingItem = useMemo(
    () => (query.data ? mapShoppingItem(query.data) : fallback),
    [fallback, query.data]
  );

  return { shoppingItem, isLoading: query.isLoading && !shoppingItem };
}
