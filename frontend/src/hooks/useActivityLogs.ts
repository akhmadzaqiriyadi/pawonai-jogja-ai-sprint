"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapActivityLog,
  type BackendActivityLog,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type { ActivityLogItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useActivityLogs(enabled: boolean) {
  const logsQuery = useQuery({
    queryKey: PAWON_KEYS.logs,
    queryFn: () => apiFetchList<BackendActivityLog>("/activity-logs?limit=100"),
    enabled,
  });

  const logs = useMemo(
    () => (logsQuery.data ?? []).map(mapActivityLog),
    [logsQuery.data]
  );

  const syncLogsMutation = useOptimisticMutation<
    BackendActivityLog[],
    {
      next: ActivityLogItem[];
      deleted: ActivityLogItem[];
      created: ActivityLogItem[];
    }
  >({
    queryKey: PAWON_KEYS.logs,
    mutationFn: async ({ deleted, created }) => {
      if (!isDemoMode()) {
        // Live backend manages audit activity logs server-side on domain mutations
        return;
      }
      await Promise.all([
        ...deleted.map((d) => apiFetch(`/activity-logs/${d.id}`, { method: "DELETE" })),
        ...created.map((c) =>
          apiFetch("/activity-logs", {
            method: "POST",
            body: JSON.stringify({
              title: c.title,
              detail: c.detail,
              type: c.type,
            }),
          })
        ),
      ]);
    },
    updater: (old = [], { next }) => {
      const byId = new Map(old.map((l) => [l.id, l]));
      const now = new Date().toISOString();
      return next.map((l) => ({
        id: l.id,
        title: l.title,
        description: l.detail,
        detail: l.detail,
        activityType: l.type,
        type: l.type,
        createdAt: byId.get(l.id)?.createdAt || now,
      }));
    },
    errorMessage: "Gagal memperbarui log aktivitas",
  });

  const setLogs: React.Dispatch<React.SetStateAction<ActivityLogItem[]>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(logs) : updater;
        const prevIds = new Set(logs.map((l) => l.id));
        const nextIds = new Set(next.map((l) => l.id));
        const deleted = logs.filter((l) => !nextIds.has(l.id));
        const created = next.filter((l) => !prevIds.has(l.id));
        if (deleted.length + created.length > 0) {
          syncLogsMutation.mutate({ next, deleted, created });
        }
      },
      [logs, syncLogsMutation]
    );

  return { logs, setLogs };
}
