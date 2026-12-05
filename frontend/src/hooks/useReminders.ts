"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapReminder,
  routeToReminderType,
  type BackendReminder,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import type { ReminderItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export function useReminders(enabled: boolean) {
  const queryClient = useQueryClient();
  const showToast = usePawonUiStore((s) => s.showToast);

  const remindersQuery = useQuery({
    queryKey: PAWON_KEYS.reminders,
    queryFn: () => apiFetchList<BackendReminder>("/reminders"),
    enabled,
  });

  const reminders: ReminderItem[] = useMemo(
    () => (remindersQuery.data ?? []).map(mapReminder),
    [remindersQuery.data]
  );

  const createMutation = useOptimisticMutation<
    BackendReminder[],
    {
      tempId: string;
      title: string;
      time: string;
      repeat: ReminderItem["repeat"];
      targetRoute: ReminderItem["targetRoute"];
    }
  >({
    queryKey: PAWON_KEYS.reminders,
    mutationFn: ({ title, time, repeat, targetRoute }) =>
      apiFetch<BackendReminder>("/reminders", {
        method: "POST",
        body: JSON.stringify(
          isDemoMode()
            ? { title, time, repeat, targetRoute, active: true }
            : {
                title,
                scheduleHhmm: time,
                frequency: repeat,
                reminderType: routeToReminderType(targetRoute),
                isActive: true,
              }
        ),
      }),
    updater: (old = [], { tempId, title, time, repeat, targetRoute }) => [
      ...old,
      {
        id: tempId,
        title,
        scheduleHhmm: time,
        time,
        frequency: repeat,
        repeat,
        reminderType: routeToReminderType(targetRoute),
        targetRoute,
        isActive: true,
        active: true,
        lastTriggeredDate: null,
        createdAt: new Date().toISOString(),
      },
    ],
    errorMessage: "Gagal menambah pengingat",
  });

  const updateMutation = useOptimisticMutation<
    BackendReminder[],
    {
      id: string;
      patch: Partial<Pick<ReminderItem, "title" | "time" | "repeat" | "targetRoute" | "active">>;
    }
  >({
    queryKey: PAWON_KEYS.reminders,
    mutationFn: ({ id, patch }) =>
      apiFetch<BackendReminder>(`/reminders/${id}`, {
        method: "PATCH",
        body: JSON.stringify(
          isDemoMode()
            ? patch
            : {
                ...(patch.title !== undefined ? { title: patch.title } : {}),
                ...(patch.time !== undefined ? { scheduleHhmm: patch.time } : {}),
                ...(patch.repeat !== undefined ? { frequency: patch.repeat } : {}),
                ...(patch.targetRoute !== undefined
                  ? { reminderType: routeToReminderType(patch.targetRoute) }
                  : {}),
                ...(patch.active !== undefined ? { isActive: patch.active } : {}),
              }
        ),
      }),
    updater: (old = [], { id, patch }) =>
      old.map((r) =>
        r.id === id
          ? {
              ...r,
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.time !== undefined
                ? { scheduleHhmm: patch.time, time: patch.time }
                : {}),
              ...(patch.repeat !== undefined
                ? { frequency: patch.repeat, repeat: patch.repeat }
                : {}),
              ...(patch.targetRoute !== undefined
                ? {
                    reminderType: routeToReminderType(patch.targetRoute),
                    targetRoute: patch.targetRoute,
                  }
                : {}),
              ...(patch.active !== undefined
                ? { isActive: patch.active, active: patch.active }
                : {}),
            }
          : r
      ),
    errorMessage: "Gagal memperbarui pengingat",
  });

  const deleteMutation = useOptimisticMutation<BackendReminder[], { id: string }>({
    queryKey: PAWON_KEYS.reminders,
    mutationFn: ({ id }) =>
      apiFetch(`/reminders/${id}`, {
        method: "DELETE",
      }),
    updater: (old = [], { id }) => old.filter((r) => r.id !== id),
    errorMessage: "Gagal menghapus pengingat",
  });

  const addReminder = useCallback(
    (
      title: string,
      time: string,
      repeat: ReminderItem["repeat"] = "harian",
      targetRoute: ReminderItem["targetRoute"] = "/belanja"
    ): ReminderItem => {
      const tempId = "rem-" + Date.now();
      createMutation.mutate({ tempId, title, time, repeat, targetRoute });
      return {
        id: tempId,
        title,
        time,
        repeat,
        targetRoute,
        active: true,
      };
    },
    [createMutation]
  );

  const updateReminder = useCallback(
    (
      id: string,
      patch: Partial<Pick<ReminderItem, "title" | "time" | "repeat" | "targetRoute" | "active">>
    ) => {
      updateMutation.mutate({ id, patch });
    },
    [updateMutation]
  );

  const toggleReminder = useCallback(
    (id: string) => {
      const current = reminders.find((r) => r.id === id);
      if (!current) return;
      updateMutation.mutate({ id, patch: { active: !current.active } });
    },
    [reminders, updateMutation]
  );

  const deleteReminder = useCallback(
    (id: string) => {
      deleteMutation.mutate({ id });
    },
    [deleteMutation]
  );

  const triggerReminderNow = useCallback(
    async (id: string) => {
      try {
        await apiFetch(`/reminders/${id}/trigger`, { method: "POST" });
        void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.notifications, refetchType: "active" });
        void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.reminders, refetchType: "active" });
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memicu pengingat");
      }
    },
    [queryClient, showToast]
  );

  const setReminders = useCallback(
    (updater: React.SetStateAction<ReminderItem[]>) => {
      const next = typeof updater === "function" ? updater(reminders) : updater;
      const nextIds = new Set(next.map((r) => r.id));

      for (const oldItem of reminders) {
        if (!nextIds.has(oldItem.id)) {
          deleteMutation.mutate({ id: oldItem.id });
        }
      }

      const prevMap = new Map(reminders.map((r) => [r.id, r]));
      for (const item of next) {
        const prev = prevMap.get(item.id);
        if (
          prev &&
          (prev.title !== item.title ||
            prev.time !== item.time ||
            prev.repeat !== item.repeat ||
            prev.targetRoute !== item.targetRoute ||
            prev.active !== item.active)
        ) {
          updateMutation.mutate({
            id: item.id,
            patch: {
              title: item.title,
              time: item.time,
              repeat: item.repeat,
              targetRoute: item.targetRoute,
              active: item.active,
            },
          });
        }
      }
    },
    [deleteMutation, reminders, updateMutation]
  );

  return {
    reminders,
    setReminders,
    addReminder,
    updateReminder,
    toggleReminder,
    deleteReminder,
    triggerReminderNow,
  };
}
