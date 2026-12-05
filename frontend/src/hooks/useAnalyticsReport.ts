"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch, type BackendAnalyticsReport } from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { PAWON_KEYS } from "./queryKeys";

export function useAnalyticsReport(
  enabled: boolean,
  days: number,
  categoryId?: string
) {
  const demo = isDemoMode();
  const safeDays = Math.max(1, Math.round(days));
  const query = categoryId
    ? `/analytics/report?days=${safeDays}&categoryId=${encodeURIComponent(categoryId)}`
    : `/analytics/report?days=${safeDays}`;

  const reportQuery = useQuery({
    queryKey: PAWON_KEYS.analyticsReport(safeDays, categoryId),
    queryFn: () => apiFetch<BackendAnalyticsReport>(query),
    enabled: enabled && !demo,
  });

  return {
    analyticsReport: reportQuery.data ?? null,
    isLoadingReport: reportQuery.isLoading,
    refetchReport: reportQuery.refetch,
  };
}
