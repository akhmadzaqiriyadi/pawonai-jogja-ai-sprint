"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch, type BackendDashboardSummary } from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { PAWON_KEYS } from "./queryKeys";

export function useDashboardSummary(enabled: boolean) {
  const demo = isDemoMode();

  const summaryQuery = useQuery({
    queryKey: PAWON_KEYS.dashboardSummary,
    queryFn: () => apiFetch<BackendDashboardSummary>("/dashboard/summary"),
    enabled: enabled && !demo,
  });

  return {
    dashboardSummary: summaryQuery.data ?? null,
    isLoadingDashboardSummary: summaryQuery.isLoading,
    refetchDashboardSummary: summaryQuery.refetch,
  };
}
