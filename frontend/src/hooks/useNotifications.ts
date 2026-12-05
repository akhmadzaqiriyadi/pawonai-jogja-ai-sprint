"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  mapNotification,
  type BackendNotification,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type { NotificationItem } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

export interface PushNotificationInput {
  kind?: string;
  title: string;
  message: string;
  severity?: "info" | "warn" | "critical" | "success";
  sourceKey?: string;
}

export function useNotifications(enabled: boolean) {
  const notifQuery = useQuery({
    queryKey: PAWON_KEYS.notifications,
    queryFn: () => apiFetchList<BackendNotification>("/notifications?limit=100"),
    enabled,
  });

  const notifications: NotificationItem[] = useMemo(
    () => (notifQuery.data ?? []).map(mapNotification),
    [notifQuery.data]
  );

  const syncNotificationsMutation = useOptimisticMutation<
    BackendNotification[],
    {
      next: NotificationItem[];
      deletedIds: string[];
      readToggled: { id: string; read: boolean }[];
      markAllRead: boolean;
    }
  >({
    queryKey: PAWON_KEYS.notifications,
    mutationFn: async ({ deletedIds, readToggled, markAllRead }) => {
      const ops: Promise<unknown>[] = [];
      if (markAllRead) {
        ops.push(apiFetch("/notifications/read-all", { method: "PATCH" }));
      } else {
        for (const item of readToggled) {
          ops.push(
            apiFetch(`/notifications/${item.id}`, {
              method: "PATCH",
              ...(isDemoMode() ? { body: JSON.stringify({ read: item.read }) } : {}),
            })
          );
        }
      }
      for (const id of deletedIds) {
        ops.push(apiFetch(`/notifications/${id}`, { method: "DELETE" }));
      }
      await Promise.all(ops);
    },
    updater: (old = [], { next }) => {
      const prevMap = new Map(old.map((o) => [o.id, o]));
      const now = new Date().toISOString();
      return next.map((n) => {
        const prev = prevMap.get(n.id);
        return prev
          ? { ...prev, title: n.title, message: n.message, isRead: n.read, read: n.read }
          : {
              id: n.id,
              notifType: n.kind || "system",
              kind: n.kind || "system",
              title: n.title,
              message: n.message,
              severity: n.severity || "info",
              isRead: n.read,
              read: n.read,
              createdAt: now,
            };
      });
    },
    errorMessage: "Gagal memperbarui notifikasi",
  });

  const pushNotificationMutation = useOptimisticMutation<
    BackendNotification[],
    { tempId: string; payload: PushNotificationInput }
  >({
    queryKey: PAWON_KEYS.notifications,
    mutationFn: ({ payload }) =>
      apiFetch<BackendNotification>("/notifications", {
        method: "POST",
        body: JSON.stringify(
          isDemoMode()
            ? payload
            : {
                title: payload.title,
                message: payload.message,
                notifType: payload.kind || "system",
              }
        ),
      }),
    updater: (old = [], { tempId, payload }) => [
      {
        id: tempId,
        notifType: payload.kind || "system",
        kind: payload.kind || "system",
        title: payload.title,
        message: payload.message,
        severity: payload.severity || "info",
        isRead: false,
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...old,
    ],
    errorMessage: "Gagal mengirim notifikasi",
  });

  const setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>> =
    useCallback(
      (updater) => {
        const next =
          typeof updater === "function" ? updater(notifications) : updater;
        const prevMap = new Map(notifications.map((n) => [n.id, n]));
        const nextIds = new Set(next.map((n) => n.id));
        const deletedIds = notifications
          .filter((n) => !nextIds.has(n.id))
          .map((n) => n.id);
        const readToggled = next
          .filter((n) => {
            const old = prevMap.get(n.id);
            return old && old.read !== n.read;
          })
          .map((n) => ({ id: n.id, read: n.read }));
        const unreadBefore = notifications.filter((n) => !n.read).length;
        const markAllRead =
          unreadBefore > 1 &&
          deletedIds.length === 0 &&
          next.length === notifications.length &&
          next.every((n) => n.read);

        if (deletedIds.length + readToggled.length > 0 || markAllRead) {
          syncNotificationsMutation.mutate({
            next,
            deletedIds,
            readToggled,
            markAllRead,
          });
        }
      },
      [notifications, syncNotificationsMutation]
    );

  const pushNotification = useCallback(
    (payload: PushNotificationInput) =>
      pushNotificationMutation
        .mutateAsync({ tempId: `notif-${Date.now()}`, payload })
        .then(() => undefined),
    [pushNotificationMutation]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return { notifications, setNotifications, pushNotification, unreadCount };
}
