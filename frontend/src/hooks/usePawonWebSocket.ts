"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getPawonWsUrl, type RealtimeWsEvent } from "@/lib/api";
import { DEMO_WS_EVENT, isDemoMode } from "@/lib/mockBackend";
import type { WsConnectionStatus } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";

const KEY_MAP: Record<string, readonly unknown[]> = {
  "store-profile": PAWON_KEYS.storeProfile,
  "demo-clock": PAWON_KEYS.demoClock,
  "dashboard-summary": PAWON_KEYS.dashboardSummary,
  "ai-insights": PAWON_KEYS.aiInsights,
  "ai-proposals": PAWON_KEYS.aiProposals,
  analytics: PAWON_KEYS.analytics,
  categories: PAWON_KEYS.categories,
  suppliers: PAWON_KEYS.suppliers,
  ingredients: PAWON_KEYS.ingredients,
  products: PAWON_KEYS.products,
  "shopping-items": PAWON_KEYS.shopping,
  sales: PAWON_KEYS.sales,
  orders: PAWON_KEYS.orders,
  purchases: PAWON_KEYS.purchases,
  "activity-logs": PAWON_KEYS.logs,
  notifications: PAWON_KEYS.notifications,
  reminders: PAWON_KEYS.reminders,
};

interface UsePawonWebSocketOptions {
  enabled: boolean;
  onNotification?: (event: RealtimeWsEvent) => void;
}

/**
 * Maintains an auto-reconnecting RFC 6455 WebSocket connection to PawonAI backend.
 * Invalidates impacted React Query caches in real time and dispatches urgent notification callbacks.
 */
export function usePawonWebSocket({
  enabled,
  onNotification,
}: UsePawonWebSocketOptions): WsConnectionStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<WsConnectionStatus>(
    enabled ? "connecting" : "offline"
  );
  const onNotifRef = useRef(onNotification);

  useEffect(() => {
    onNotifRef.current = onNotification;
  }, [onNotification]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    if (isDemoMode()) {
      const connectTimer = setTimeout(() => {
        setStatus("connected");
      }, 0);

      const onDemoWs = (ev: Event) => {
        const event = (ev as CustomEvent<RealtimeWsEvent>).detail;
        if (!event || typeof event.eventType !== "string") return;

        const targets = new Set<readonly unknown[]>([PAWON_KEYS.notifications]);
        for (const key of event.invalidateKeys || []) {
          const qk = KEY_MAP[key];
          if (qk) targets.add(qk);
        }
        for (const qk of targets) {
          void queryClient.invalidateQueries({
            queryKey: qk,
            refetchType: "active",
          });
        }

        if (
          event.eventType === "notification.created" ||
          event.eventType === "notification" ||
          event.eventType === "ai_proposal" ||
          event.domain === "notifications" ||
          event.domain === "reminders"
        ) {
          onNotifRef.current?.(event);
        }
      };

      window.addEventListener(DEMO_WS_EVENT, onDemoWs);
      return () => {
        clearTimeout(connectTimer);
        window.removeEventListener(DEMO_WS_EVENT, onDemoWs);
      };
    }

    let disposed = false;
    let attempt = 0;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");

      try {
        socket = new WebSocket(getPawonWsUrl());
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        if (disposed) return;
        const wasReconnecting = attempt > 0;
        attempt = 0;
        setStatus("connected");
        if (wasReconnecting) {
          void queryClient.invalidateQueries({
            queryKey: PAWON_KEYS.all,
            refetchType: "active",
          });
        }
      };

      socket.onmessage = (msg) => {
        if (disposed || typeof msg.data !== "string") return;
        try {
          const event = JSON.parse(msg.data) as RealtimeWsEvent;
          if (!event || typeof event.eventType !== "string") return;

          const targets = new Set<readonly unknown[]>([PAWON_KEYS.notifications]);
          for (const key of event.invalidateKeys || []) {
            const qk = KEY_MAP[key];
            if (qk) targets.add(qk);
            if (key === "sales" || key === "products") {
              targets.add(PAWON_KEYS.posSuggest);
            }
          }
          for (const qk of targets) {
            void queryClient.invalidateQueries({
              queryKey: qk,
              refetchType: "active",
            });
          }

          if (event.eventType === "notification.created" || event.eventType === "demo_reset") {
            onNotifRef.current?.(event);
          }
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setStatus("reconnecting");
        scheduleReconnect();
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      attempt += 1;
      const delayMs = Math.min(10_000, 1000 * Math.pow(1.6, Math.min(attempt - 1, 5)));
      reconnectTimer = setTimeout(connect, delayMs);
    };

    queueMicrotask(connect);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && socket.readyState <= WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [enabled, queryClient]);

  return enabled ? status : "offline";
}
