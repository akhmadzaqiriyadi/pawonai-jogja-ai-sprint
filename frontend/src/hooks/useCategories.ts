"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchList, type BackendCategory } from "@/lib/api";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useCategories(enabled: boolean) {
  const showToast = usePawonUiStore((s) => s.showToast);

  const categoriesQuery = useQuery({
    queryKey: PAWON_KEYS.categories,
    queryFn: () => apiFetchList<BackendCategory>("/categories?limit=100"),
    enabled,
  });

  const backendCategories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  );
  const categories = useMemo(
    () => backendCategories.map((c) => c.name),
    [backendCategories]
  );

  const addMutation = useOptimisticMutation<BackendCategory[], string>({
    queryKey: PAWON_KEYS.categories,
    mutationFn: (clean) =>
      apiFetch<BackendCategory>("/categories", {
        method: "POST",
        body: JSON.stringify({ name: clean }),
      }),
    updater: (old = [], clean) =>
      old.some((c) => c.name === clean)
        ? old
        : [...old, { id: `temp-cat-${Date.now()}`, name: clean, createdAt: new Date().toISOString() }],
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal menambah kategori",
  });

  const updateMutation = useOptimisticMutation<
    BackendCategory[],
    { id: string; oldName: string; newName: string }
  >({
    queryKey: PAWON_KEYS.categories,
    mutationFn: ({ id, newName }) =>
      apiFetch<BackendCategory>(`/categories/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: newName }),
      }),
    updater: (old = [], { id, newName }) =>
      old.map((c) => (c.id === id ? { ...c, name: newName } : c)),
    invalidateKeys: [PAWON_KEYS.products, PAWON_KEYS.logs],
    errorMessage: "Gagal mengubah kategori",
  });

  const deleteMutation = useOptimisticMutation<BackendCategory[], string>({
    queryKey: PAWON_KEYS.categories,
    mutationFn: (id) => apiFetch<void>(`/categories/${id}`, { method: "DELETE" }),
    updater: (old = [], id) => old.filter((c) => c.id !== id),
    invalidateKeys: [PAWON_KEYS.logs],
    errorMessage: "Gagal menghapus kategori",
  });

  const addCategory = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      addMutation.mutate(clean, {
        onSuccess: () => showToast(`Kategori "${clean}" ditambahkan`),
      });
    },
    [addMutation, showToast]
  );

  const updateCategory = useCallback(
    (oldName: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      const target = backendCategories.find((c) => c.name === oldName);
      if (!target) return;
      updateMutation.mutate(
        { id: target.id, oldName, newName: clean },
        { onSuccess: () => showToast(`Kategori "${clean}" diperbarui`) }
      );
    },
    [backendCategories, showToast, updateMutation]
  );

  const deleteCategory = useCallback(
    (name: string) => {
      const target = backendCategories.find((c) => c.name === name);
      if (!target) return;
      deleteMutation.mutate(target.id, {
        onSuccess: () => showToast(`Kategori "${name}" dihapus`),
      });
    },
    [backendCategories, deleteMutation, showToast]
  );

  return {
    backendCategories,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
  };
}
