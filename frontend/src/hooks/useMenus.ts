"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapProductToMenu,
  parseQtyNumber,
  type BackendCategory,
  type BackendIngredient,
  type BackendProduct,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { calcMarginPercent, type MenuItem } from "@/types/pawonai";
import { convertUnitQty, normalizeUnit } from "@/lib/validation";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useMenus(
  enabled: boolean,
  backendIngredients: BackendIngredient[],
  backendCategories: BackendCategory[] = []
) {
  const productsQuery = useQuery({
    queryKey: PAWON_KEYS.products,
    queryFn: () => apiFetchList<BackendProduct>("/products?limit=100"),
    enabled,
  });

  const menus = useMemo(
    () => (productsQuery.data ?? []).map(mapProductToMenu),
    [productsQuery.data]
  );

  const syncProductToBackend = useCallback(
    async (menu: MenuItem, isUpdate: boolean) => {
      const currentIngs = [...backendIngredients];
      const recipeItems: { ingredientId: string; qtyPerUnit: number }[] = [];

      for (const ingCost of menu.ingredients) {
        const { qty, unit } = parseQtyNumber(ingCost.qty);
        let match = currentIngs.find(
          (i) => i.name.toLowerCase() === ingCost.item.trim().toLowerCase()
        );
        if (!match) {
          const normUnit = normalizeUnit(unit);
          const unitPrice = qty > 0 ? Math.round(ingCost.cost / qty) : ingCost.cost;
          match = await apiFetch<BackendIngredient>("/ingredients", {
            method: "POST",
            body: JSON.stringify({
              name: ingCost.item.trim(),
              unit: normUnit,
              currentStock: 0,
              lastUnitPrice: Math.max(0, unitPrice),
              minThreshold: 200,
            }),
          });
          currentIngs.push(match);
        }
        const convertedQty = Math.round(convertUnitQty(qty, unit, match.unit) * 10000) / 10000;
        recipeItems.push({ ingredientId: match.id, qtyPerUnit: convertedQty });
      }

      const matchedCat = backendCategories.find(
        (c) => c.name.trim().toLowerCase() === (menu.category || "").trim().toLowerCase()
      );

      if (isDemoMode()) {
        await apiFetch(isUpdate ? `/products/${menu.id}` : "/products", {
          method: isUpdate ? "PUT" : "POST",
          body: JSON.stringify({
            name: menu.name,
            category: menu.category || "Menu Utama",
            sellingPrice: Math.max(1, Math.round(menu.sellPrice)),
            unit: "porsi",
            recipeItems,
          }),
        });
        return;
      }

      const payload = {
        name: menu.name,
        categoryId: matchedCat?.id ?? null,
        sellingPrice: Math.max(1, Math.round(menu.sellPrice)),
        unit: "porsi",
        recipes: recipeItems,
      };

      await apiFetch(isUpdate ? `/products/${menu.id}` : "/products", {
        method: isUpdate ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
    },
    [backendCategories, backendIngredients]
  );

  const syncMenusMutation = useOptimisticMutation<
    BackendProduct[],
    {
      next: MenuItem[];
      deleted: MenuItem[];
      created: MenuItem[];
      updated: MenuItem[];
    }
  >({
    queryKey: PAWON_KEYS.products,
    mutationFn: async ({ deleted, created, updated }) => {
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/products/${d.id}`, { method: "DELETE" })),
        ...created.map((c) => syncProductToBackend(c, false)),
        ...updated.map((u) => syncProductToBackend(u, true)),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((p) => [p.id, p]));
      const now = new Date().toISOString();
      return next.map((m) => {
        const existing = byId.get(m.id);
        const mappedRecipes = m.ingredients.map((ing) => {
          const parsed = parseQtyNumber(ing.qty);
          const unitPrice = parsed.qty > 0 ? Math.round(ing.cost / parsed.qty) : ing.cost;
          return {
            ingredientId: `temp-${ing.item}`,
            ingredientName: ing.item,
            unit: parsed.unit,
            qtyPerUnit: parsed.qty,
            lastUnitPrice: unitPrice,
            lineCost: ing.cost,
            unitPrice,
          };
        });
        return {
          id: m.id,
          name: m.name,
          categoryName: m.category,
          category: m.category,
          sellingPrice: m.sellPrice,
          unit: existing?.unit || "porsi",
          hpp: m.hpp,
          marginPct: calcMarginPercent(m.hpp, m.sellPrice),
          recipes: mappedRecipes,
          recipeItems: mappedRecipes,
          createdAt: existing?.createdAt || now,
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
    errorMessage: "Gagal menyimpan menu",
  });

  const setMenus: React.Dispatch<React.SetStateAction<MenuItem[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(menus) : updater;
        const prevIds = new Set(menus.map((m) => m.id));
        const nextIds = new Set(next.map((m) => m.id));
        const deleted = menus.filter((m) => !nextIds.has(m.id));
        const created = next.filter((m) => !prevIds.has(m.id));
        const updated = next.filter((m) => {
          const old = menus.find((o) => o.id === m.id);
          return (
            old &&
            (old.name !== m.name ||
              old.category !== m.category ||
              old.sellPrice !== m.sellPrice ||
              JSON.stringify(old.ingredients) !== JSON.stringify(m.ingredients))
          );
        });
        if (deleted.length + created.length + updated.length > 0) {
          syncMenusMutation.mutate({ next, deleted, created, updated });
        }
      },
      [menus, syncMenusMutation]
    );

  return { menus, setMenus };
}
