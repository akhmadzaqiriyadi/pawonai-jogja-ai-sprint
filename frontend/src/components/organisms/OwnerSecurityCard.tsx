"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormField, LiquidButton } from "@/components/atoms";
import {
  authProfileSchema,
  blockNonNumericKey,
  pinRegisterOptions,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { AuthUserProfile } from "@/types/pawonai";

type AuthProfileValues = z.infer<typeof authProfileSchema>;

interface OwnerSecurityCardProps {
  defaultOwnerName: string;
  authUser: AuthUserProfile | null;
  onUpdateAuthProfile: (payload: {
    fullName?: string;
    currentPin?: string;
    newPin?: string;
  }) => Promise<void>;
}

export function OwnerSecurityCard({
  defaultOwnerName,
  authUser,
  onUpdateAuthProfile,
}: OwnerSecurityCardProps) {
  const [savingAuth, setSavingAuth] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const initialName = authUser?.fullName || defaultOwnerName || "";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AuthProfileValues>({
    resolver: zodResolver(authProfileSchema),
    defaultValues: { fullName: initialName, currentPin: "", newPin: "" },
    values: { fullName: initialName, currentPin: "", newPin: "" },
  });

  const submitAuth = handleSubmit(async (data) => {
    setAuthFeedback(null);
    setSavingAuth(true);
    try {
      await onUpdateAuthProfile({
        fullName: data.fullName.trim(),
        ...(data.newPin?.trim()
          ? { currentPin: data.currentPin?.trim(), newPin: data.newPin.trim() }
          : {}),
      });
      reset({ fullName: data.fullName.trim(), currentPin: "", newPin: "" });
      setAuthFeedback({ type: "ok", text: "Akun & keamanan berhasil diperbarui" });
    } catch (err) {
      setAuthFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memperbarui akun",
      });
    } finally {
      setSavingAuth(false);
    }
  });

  return (
    <form data-gsap-item onSubmit={submitAuth} className={styles.card}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
        KEAMANAN & AKUN PEMILIK
      </div>
      {authUser?.phone && (
        <div className={styles.rowLine}>
          <span>WhatsApp Login</span>
          <strong>{authUser.phone}</strong>
        </div>
      )}
      <FormField label="Nama Pemilik Akun" required error={errors.fullName?.message}>
        <input
          className={styles.inputField}
          placeholder="Misal: Bu Sari"
          {...register("fullName")}
        />
      </FormField>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <FormField label="PIN Lama (opsional)" error={errors.currentPin?.message}>
          <input
            className={styles.inputField}
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="••••••"
            onKeyDown={blockNonNumericKey}
            {...register("currentPin", pinRegisterOptions)}
          />
        </FormField>
        <FormField label="PIN Baru (6 digit)" error={errors.newPin?.message}>
          <input
            className={styles.inputField}
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="••••••"
            onKeyDown={blockNonNumericKey}
            {...register("newPin", pinRegisterOptions)}
          />
        </FormField>
      </div>
      {authFeedback && (
        <div
          role="status"
          style={{
            fontSize: 12,
            fontWeight: 650,
            color: authFeedback.type === "ok" ? "#047857" : "#b91c1c",
          }}
        >
          {authFeedback.text}
        </div>
      )}
      <LiquidButton type="submit" variant="glass" disabled={savingAuth}>
        {savingAuth ? "Menyimpan Akun..." : "Simpan Akun & PIN"}
      </LiquidButton>
    </form>
  );
}
