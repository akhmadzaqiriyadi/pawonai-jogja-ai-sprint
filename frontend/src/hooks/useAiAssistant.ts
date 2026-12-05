"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  apiFetchList,
  type BackendAiCommandResponse,
  type BackendAiFeedbackDto,
  type BackendAiFeedbackPayload,
  type BackendAiInsights,
  type BackendAiProposal,
  type BackendCopilotPayload,
  type BackendPosCartItemInput,
  type BackendPosSuggestResponse,
  type BackendScanReceiptPayload,
  type BackendVoiceCommandPayload,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import { PAWON_KEYS } from "./queryKeys";

export function useAiInsights(enabled: boolean) {
  const demo = isDemoMode();

  const insightsQuery = useQuery({
    queryKey: PAWON_KEYS.aiInsights,
    queryFn: () => apiFetch<BackendAiInsights>("/ai/insights"),
    enabled: enabled && !demo,
  });

  return {
    aiInsights: insightsQuery.data ?? null,
    isLoadingInsights: insightsQuery.isLoading,
    refetchInsights: insightsQuery.refetch,
  };
}

export function useAiProposals(enabled: boolean) {
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  const proposalsQuery = useQuery({
    queryKey: PAWON_KEYS.aiProposals,
    queryFn: () => apiFetchList<BackendAiProposal>("/ai/proposals?limit=20"),
    enabled: enabled && !demo,
  });

  const invalidateRelated = useCallback(() => {
    const keys: readonly (readonly unknown[])[] = [
      PAWON_KEYS.aiProposals,
      PAWON_KEYS.sales,
      PAWON_KEYS.orders,
      PAWON_KEYS.purchases,
      PAWON_KEYS.ingredients,
      PAWON_KEYS.products,
      PAWON_KEYS.shopping,
      PAWON_KEYS.reminders,
      PAWON_KEYS.notifications,
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.analytics,
      PAWON_KEYS.posSuggest,
    ];
    for (const qk of keys) {
      void queryClient.invalidateQueries({ queryKey: qk, refetchType: "active" });
    }
  }, [queryClient]);

  const acceptMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<BackendAiProposal>(`/ai/proposals/${id}/accept`, {
        method: "POST",
      }),
    onSuccess: invalidateRelated,
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<BackendAiProposal>(`/ai/proposals/${id}/reject`, {
        method: "POST",
      }),
    onSuccess: invalidateRelated,
  });

  const proposals = useMemo(
    () => proposalsQuery.data ?? [],
    [proposalsQuery.data]
  );

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === "pending"),
    [proposals]
  );

  const acceptProposal = useCallback(
    (id: string) => acceptMutation.mutateAsync(id),
    [acceptMutation]
  );

  const rejectProposal = useCallback(
    (id: string) => rejectMutation.mutateAsync(id),
    [rejectMutation]
  );

  return {
    proposals,
    pendingProposals,
    acceptProposal,
    rejectProposal,
    isResolvingProposal: acceptMutation.isPending || rejectMutation.isPending,
  };
}

export function useAiCopilot() {
  const queryClient = useQueryClient();

  const invalidateAfterCommand = useCallback(
    (executed?: boolean) => {
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.aiProposals,
        refetchType: "active",
      });
      if (!executed) return;
      const keys: readonly (readonly unknown[])[] = [
        PAWON_KEYS.sales,
        PAWON_KEYS.orders,
        PAWON_KEYS.purchases,
        PAWON_KEYS.ingredients,
        PAWON_KEYS.products,
        PAWON_KEYS.shopping,
        PAWON_KEYS.reminders,
        PAWON_KEYS.notifications,
        PAWON_KEYS.logs,
        PAWON_KEYS.dashboardSummary,
        PAWON_KEYS.aiInsights,
        PAWON_KEYS.analytics,
        PAWON_KEYS.posSuggest,
      ];
      for (const qk of keys) {
        void queryClient.invalidateQueries({ queryKey: qk, refetchType: "active" });
      }
    },
    [queryClient]
  );

  const copilotMutation = useMutation({
    mutationFn: (payload: BackendCopilotPayload) =>
      apiFetch<BackendAiCommandResponse>("/ai/copilot", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => invalidateAfterCommand(res.executed),
  });

  const voiceMutation = useMutation({
    mutationFn: (payload: BackendVoiceCommandPayload) =>
      apiFetch<BackendAiCommandResponse>("/ai/voice-command", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => invalidateAfterCommand(res.executed),
  });

  const scanReceiptMutation = useMutation({
    mutationFn: (payload: BackendScanReceiptPayload) =>
      apiFetch<BackendAiCommandResponse>("/ai/scan-receipt", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => invalidateAfterCommand(res.executed),
  });

  const feedbackMutation = useMutation({
    mutationFn: (payload: BackendAiFeedbackPayload) =>
      apiFetch<BackendAiFeedbackDto>("/ai/feedback", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  });

  const sendCopilot = useCallback(
    (payload: BackendCopilotPayload) => copilotMutation.mutateAsync(payload),
    [copilotMutation]
  );

  const sendVoiceCommand = useCallback(
    (payload: BackendVoiceCommandPayload) => voiceMutation.mutateAsync(payload),
    [voiceMutation]
  );

  const scanReceipt = useCallback(
    (payload: BackendScanReceiptPayload) => scanReceiptMutation.mutateAsync(payload),
    [scanReceiptMutation]
  );

  const sendFeedback = useCallback(
    (payload: BackendAiFeedbackPayload) => feedbackMutation.mutateAsync(payload),
    [feedbackMutation]
  );

  return {
    sendCopilot,
    sendVoiceCommand,
    scanReceipt,
    sendFeedback,
    isCopilotPending:
      copilotMutation.isPending ||
      voiceMutation.isPending ||
      scanReceiptMutation.isPending,
  };
}

export function usePosSuggest(
  enabled: boolean,
  cartItems: BackendPosCartItemInput[],
  customerNote?: string
) {
  const demo = isDemoMode();
  const cartKey = useMemo(
    () =>
      cartItems
        .filter((c) => (c.qty ?? 0) > 0)
        .map((c) => `${c.productId ?? c.productName ?? ""}:${c.qty ?? 1}`)
        .sort()
        .join("|"),
    [cartItems]
  );

  const query = useQuery({
    queryKey: [...PAWON_KEYS.posSuggest, cartKey, customerNote || ""],
    queryFn: () =>
      apiFetch<BackendPosSuggestResponse>("/ai/pos-suggest", {
        method: "POST",
        body: JSON.stringify({
          cartItems: cartItems.filter((c) => (c.qty ?? 0) > 0),
          customerNote: customerNote?.trim() || null,
          limit: 3,
        }),
      }),
    enabled: enabled && !demo && cartKey.length > 0,
    staleTime: 15_000,
  });

  return {
    suggestions: query.data?.suggestions ?? [],
    strategySummary: query.data?.strategySummary ?? "",
    isLoadingSuggestions: query.isFetching,
  };
}
