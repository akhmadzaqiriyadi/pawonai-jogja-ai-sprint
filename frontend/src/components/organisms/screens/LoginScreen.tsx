"use client";

import { useState } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FormField, LiquidButton, PrefixedInput } from "@/components/atoms";
import {
  blockNonNumericKey,
  blockNonPhoneKey,
  loginSchema,
  phoneRegisterOptions,
  pinRegisterOptions,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";

type LoginValues = z.infer<typeof loginSchema>;

interface LoginScreenProps {
  defaultStoreName: string;
  onLogin: (phone: string, pin: string) => Promise<void> | void;
}

export function LoginScreen({ defaultStoreName, onLogin }: LoginScreenProps) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      phone: "081227009988",
      pin: "123456",
    },
  });

  const submitHandler = handleSubmit(async (data) => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await onLogin(data.phone, data.pin);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Gagal masuk. Periksa nomor WA dan PIN."
      );
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <main
      className={styles.stage}
      style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}
    >
      <form
        onSubmit={submitHandler}
        className={styles.card}
        style={{ width: "100%", maxWidth: 400, padding: 24, gap: 16 }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
          <Image
            src="/icons/icon-192.png"
            alt="PawonAI"
            width={68}
            height={68}
            style={{ borderRadius: 18 }}
          />
          <div>
            <div style={{ fontSize: 20, fontWeight: 750, color: "#08182e" }}>Masuk ke PawonAI</div>
            <div style={{ fontSize: 13, color: "#52647c", marginTop: 4 }}>{defaultStoreName}</div>
          </div>
        </div>

        {authError ? (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              background: "rgba(217, 45, 32, 0.1)",
              color: "#b42318",
              fontSize: 12.5,
              fontWeight: 600,
              textAlign: "center",
            }}
          >
            {authError}
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <FormField label="Nomor WhatsApp" required error={errors.phone?.message}>
            <PrefixedInput
              prefix="+62"
              type="tel"
              inputMode="tel"
              placeholder="81227009988"
              onKeyDown={blockNonPhoneKey}
              {...register("phone", phoneRegisterOptions)}
            />
          </FormField>
          <FormField label="PIN Keamanan (6 Digit)" required error={errors.pin?.message}>
            <input
              className={styles.inputField}
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••••"
              onKeyDown={blockNonNumericKey}
              {...register("pin", pinRegisterOptions)}
            />
          </FormField>
        </div>

        <LiquidButton type="submit" variant="primary" disabled={submitting}>
          {submitting ? "Memverifikasi..." : "Masuk ke Warung"}
        </LiquidButton>
      </form>
    </main>
  );
}
