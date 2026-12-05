"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  mapAuthUser,
  setAuthToken,
  type BackendAuthMe,
  type BackendAuthSession,
  type BackendUser,
} from "@/lib/api";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import { PAWON_KEYS } from "./queryKeys";

export function usePawonAuth() {
  const queryClient = useQueryClient();
  const hasSession = usePawonUiStore((s) => s.hasSession);
  const setHasSession = usePawonUiStore((s) => s.setHasSession);
  const showToast = usePawonUiStore((s) => s.showToast);

  const authQuery = useQuery({
    queryKey: PAWON_KEYS.authMe,
    queryFn: () => apiFetch<BackendAuthMe>("/auth/me"),
    enabled: hasSession,
    retry: false,
  });

  useEffect(() => {
    if (authQuery.isError) {
      setAuthToken(null);
      setHasSession(false);
    }
  }, [authQuery.isError, setHasSession]);

  const isLoggedIn = hasSession && !authQuery.isError;
  const authUser = useMemo(
    () => (authQuery.data?.user ? mapAuthUser(authQuery.data.user) : null),
    [authQuery.data]
  );

  const loginMutation = useMutation({
    mutationFn: ({ phone, pin }: { phone: string; pin: string }) =>
      apiFetch<BackendAuthSession>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ phone, pin }),
      }),
    onSuccess: (res) => {
      setAuthToken(res.token);
      queryClient.setQueryData(PAWON_KEYS.storeProfile, res.storeProfile);
      queryClient.setQueryData<BackendAuthMe>(PAWON_KEYS.authMe, {
        user: res.user,
        storeProfile: res.storeProfile,
      });
      setHasSession(true);
      void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.all });
      showToast(`Selamat datang, ${res.user.fullName}`);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch("/auth/logout", { method: "POST" }),
    onSettled: () => {
      setAuthToken(null);
      setHasSession(false);
      queryClient.removeQueries({ queryKey: PAWON_KEYS.all });
    },
  });

  const updateAuthProfileMutation = useMutation({
    mutationFn: (payload: {
      fullName?: string;
      currentPin?: string;
      newPin?: string;
    }) =>
      apiFetch<BackendUser>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (updatedUser) => {
      queryClient.setQueryData<BackendAuthMe>(PAWON_KEYS.authMe, (old) =>
        old ? { ...old, user: updatedUser } : old
      );
      void queryClient.invalidateQueries({
        queryKey: PAWON_KEYS.logs,
        refetchType: "active",
      });
    },
  });

  const handleLogin = useCallback(
    (phone: string, pin: string) =>
      loginMutation.mutateAsync({ phone, pin }).then(() => undefined),
    [loginMutation]
  );

  const logout = useCallback(() => {
    logoutMutation.mutate();
  }, [logoutMutation]);

  const updateAuthProfile = useCallback(
    (payload: { fullName?: string; currentPin?: string; newPin?: string }) =>
      updateAuthProfileMutation.mutateAsync(payload).then(() => undefined),
    [updateAuthProfileMutation]
  );

  return {
    isLoggedIn,
    authUser,
    handleLogin,
    logout,
    updateAuthProfile,
  };
}
