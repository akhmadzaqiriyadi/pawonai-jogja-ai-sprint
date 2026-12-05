"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PAWON_KEYS } from "@/hooks/queryKeys";
import {
  flushOfflineMutations,
  listOfflineMutations,
  OFFLINE_QUEUE_EVENT,
} from "@/lib/offlineQueue";

export function OfflineSyncIndicator() {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [recentSynced, setRecentSynced] = useState<number>(0);

  const refreshQueue = useCallback(async () => {
    const items = await listOfflineMutations();
    setPendingCount(items.length);
  }, []);

  const handleManualSync = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setSyncing(true);
    try {
      const { synced, remaining } = await flushOfflineMutations();
      setPendingCount(remaining);
      if (synced > 0) {
        setRecentSynced(synced);
        void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.all });
        window.setTimeout(() => setRecentSynced(0), 3200);
      }
    } finally {
      setSyncing(false);
    }
  }, [queryClient]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    void listOfflineMutations().then((items) => {
      if (active) setPendingCount(items.length);
    });

    const onOnline = () => {
      setIsOnline(true);
      void handleManualSync();
    };
    const onOffline = () => {
      setIsOnline(false);
      void refreshQueue();
    };
    const onQueueChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ offline?: boolean }>).detail;
      if (detail?.offline) {
        setIsOnline(false);
      }
      void refreshQueue();
    };
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === "PAWON_OFFLINE_SYNCED") {
        void refreshQueue();
        setRecentSynced((prev) => (prev > 0 ? prev : 1));
        window.setTimeout(() => setRecentSynced(0), 3200);
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [handleManualSync, refreshQueue]);

  if (isOnline && pendingCount === 0 && !syncing && recentSynced === 0) {
    return null;
  }

  const isSuccess = isOnline && !syncing && pendingCount === 0 && recentSynced > 0;
  const isOffline = !isOnline;

  const palette = isOffline
    ? {
        bg: "rgba(254, 243, 199, 0.92)",
        border: "rgba(217, 119, 6, 0.35)",
        text: "#92400e",
        dot: "#d97706",
      }
    : isSuccess
      ? {
          bg: "rgba(220, 252, 231, 0.92)",
          border: "rgba(22, 163, 74, 0.3)",
          text: "#166534",
          dot: "#16a34a",
        }
      : {
          bg: "rgba(224, 242, 254, 0.92)",
          border: "rgba(2, 132, 199, 0.3)",
          text: "#075985",
          dot: "#0284c7",
        };

  const label = isOffline
    ? pendingCount > 0
      ? `Offline · ${pendingCount} data tersimpan`
      : "Mode Offline · Data aman di HP"
    : syncing
      ? `Menyinkronkan ${pendingCount} data...`
      : isSuccess
        ? `${recentSynced} transaksi tersinkron`
        : `${pendingCount} data menunggu sinkron`;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        padding: "8px 12px",
        marginBottom: 10,
        borderRadius: 14,
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        backdropFilter: "blur(16px) saturate(180%)",
        WebkitBackdropFilter: "blur(16px) saturate(180%)",
        color: palette.text,
        fontSize: 12,
        fontWeight: 700,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: palette.dot,
            flexShrink: 0,
          }}
        />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {label}
        </span>
      </div>
      {isOnline && pendingCount > 0 && !syncing && (
        <button
          type="button"
          onClick={() => void handleManualSync()}
          style={{
            border: "none",
            background: "#0284c7",
            color: "#ffffff",
            borderRadius: 999,
            padding: "4px 10px",
            fontSize: 11,
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          Sinkronkan
        </button>
      )}
    </div>
  );
}
