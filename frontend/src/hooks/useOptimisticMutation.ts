"use client";

import {
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { usePawonUiStore } from "@/store/usePawonUiStore";

interface OptimisticMutationConfig<TData, TVariables> {
  queryKey: QueryKey;
  mutationFn: (vars: TVariables) => Promise<unknown>;
  updater: (prev: TData | undefined, vars: TVariables) => TData | undefined;
  invalidateKeys?: readonly QueryKey[];
  errorMessage?: string;
}

/**
 * Shared optimistic mutation hook that updates React Query cache immediately on mutate,
 * rolls back cleanly if the API rejects, and silently refreshes active queries in background
 * without resetting cached UI state.
 */
export function useOptimisticMutation<TData, TVariables>({
  queryKey,
  mutationFn,
  updater,
  invalidateKeys = [],
  errorMessage = "Gagal menyimpan perubahan",
}: OptimisticMutationConfig<TData, TVariables>) {
  const queryClient = useQueryClient();
  const showToast = usePawonUiStore((s) => s.showToast);

  return useMutation({
    mutationFn,
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TData>(queryKey);
      queryClient.setQueryData<TData>(queryKey, (old) => updater(old, vars));
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      showToast(err instanceof Error ? err.message : errorMessage);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey, refetchType: "active" });
      for (const extraKey of invalidateKeys) {
        void queryClient.invalidateQueries({ queryKey: extraKey, refetchType: "active" });
      }
    },
  });
}
