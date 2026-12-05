"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  mapStoreProfile,
  type BackendStoreProfile,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mockBackend";
import type { StoreProfile } from "@/types/pawonai";
import { PAWON_KEYS } from "./queryKeys";
import { useOptimisticMutation } from "./useOptimisticMutation";

const EMPTY_PROFILE: StoreProfile = {
  name: "PawonAI Warung Jogja",
  owner: "Bu Sari",
  location: "Yogyakarta",
  market: "Pasar Beringharjo",
  targetMargin: 35,
};

export function useStoreProfile(enabled: boolean) {
  const profileQuery = useQuery({
    queryKey: PAWON_KEYS.storeProfile,
    queryFn: () => apiFetch<BackendStoreProfile>("/store-profile"),
    enabled,
  });

  const profile: StoreProfile = useMemo(
    () => (profileQuery.data ? mapStoreProfile(profileQuery.data) : EMPTY_PROFILE),
    [profileQuery.data]
  );

  const updateProfileMutation = useOptimisticMutation<
    BackendStoreProfile,
    StoreProfile
  >({
    queryKey: PAWON_KEYS.storeProfile,
    mutationFn: (next) => {
      if (isDemoMode()) {
        return apiFetch<BackendStoreProfile>("/store-profile", {
          method: "PUT",
          body: JSON.stringify(next),
        });
      }
      return apiFetch<BackendStoreProfile>("/store-profile", {
        method: "PATCH",
        body: JSON.stringify({
          storeName: next.name,
          ownerName: next.owner,
          address: next.location,
          targetMarginPct: next.targetMargin,
        }),
      });
    },
    updater: (old, next) => ({
      ...old,
      storeName: next.name,
      ownerName: next.owner,
      address: next.location,
      targetMarginPct: next.targetMargin,
      name: next.name,
      owner: next.owner,
      location: next.location,
      market: next.market,
      targetMargin: next.targetMargin,
      updatedAt: old?.updatedAt || new Date().toISOString(),
    }),
    invalidateKeys: [
      PAWON_KEYS.logs,
      PAWON_KEYS.dashboardSummary,
      PAWON_KEYS.aiInsights,
      PAWON_KEYS.demoClock,
    ],
    errorMessage: "Gagal menyimpan profil toko",
  });

  const setProfile: React.Dispatch<React.SetStateAction<StoreProfile>> =
    useCallback(
      (updater) => {
        const next = typeof updater === "function" ? updater(profile) : updater;
        updateProfileMutation.mutate(next);
      },
      [profile, updateProfileMutation]
    );

  return { profile, setProfile };
}
