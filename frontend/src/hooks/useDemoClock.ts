"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type BackendDemoClock } from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useDemoClock(enabled: boolean) {
  const demo = isDemoMode();

  const demoClockQuery = useQuery({
    queryKey: PAWON_KEYS.demoClock,
    queryFn: () => apiFetch<BackendDemoClock>("/demo-clock"),
    enabled: enabled && !demo,
  });

  const updateClockMutation = useOptimisticMutation<
    BackendDemoClock,
    string | null
  >({
    queryKey: PAWON_KEYS.demoClock,
    mutationFn: (demoTimeOverride) =>
      apiFetch<BackendDemoClock>("/demo-clock", {
        method: "PATCH",
        body: JSON.stringify({ demoTimeOverride }),
      }),
    updater: (old, demoTimeOverride) => ({
      demoTimeOverride,
      effectiveTimeWib: demoTimeOverride || old?.effectiveTimeWib || "12:00",
      period: old?.period || "siang",
      greeting: old?.greeting || "Halo",
      isSimulated: Boolean(demoTimeOverride),
    }),
    invalidateKeys: [
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.storeProfile,
      PAWON_KEYS.notifications,
      PAWON_KEYS.reminders,
    ],
    errorMessage: "Gagal memperbarui jam demo WIB",
  });

  const updateDemoClock = useCallback(
    (demoTimeOverride: string | null) =>
      updateClockMutation.mutateAsync(demoTimeOverride).then(() => undefined),
    [updateClockMutation]
  );

  return {
    demoClock: demoClockQuery.data ?? null,
    isUpdatingDemoClock: updateClockMutation.isPending,
    updateDemoClock,
  };
}
