"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormField, LiquidButton, PrefixedInput } from "@/components/atoms";
import {
  blockNonNumericKey,
  numericRegisterOptions,
  storeProfileSchema,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { StoreProfile } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface StoreEditScreenProps {
  profile: StoreProfile;
  onBack: () => void;
  onSave: (updated: StoreProfile) => void;
}

export function StoreEditScreen({ profile, onBack, onSave }: StoreEditScreenProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StoreProfile>({
    resolver: zodResolver(storeProfileSchema),
    defaultValues: profile,
    values: profile,
  });

  return (
    <form
      onSubmit={handleSubmit(onSave)}
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <SubScreenHeader title="Edit Profil Toko" onBack={onBack} />

      <div className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>DATA USAHA</div>
        <FormField label="Nama Toko / Warung" required error={errors.name?.message}>
          <input
            className={styles.inputField}
            placeholder="Misal: Warung Mbak Sari"
            {...register("name")}
          />
        </FormField>
        <FormField label="Nama Pemilik" required error={errors.owner?.message}>
          <input
            className={styles.inputField}
            placeholder="Misal: Ibu Sari"
            {...register("owner")}
          />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <FormField label="Lokasi / Kecamatan" required error={errors.location?.message}>
            <input
              className={styles.inputField}
              placeholder="Kotagede"
              {...register("location")}
            />
          </FormField>
          <FormField label="Target Margin" required error={errors.targetMargin?.message}>
            <PrefixedInput
              suffix="%"
              type="text"
              inputMode="numeric"
              placeholder="45"
              onKeyDown={blockNonNumericKey}
              {...register("targetMargin", numericRegisterOptions)}
            />
          </FormField>
        </div>
        <FormField label="Pasar Utama" required error={errors.market?.message}>
          <input
            className={styles.inputField}
            placeholder="Pasar Beringharjo"
            {...register("market")}
          />
        </FormField>
      </div>

      <LiquidButton type="submit" variant="primary">
        Simpan Profil Toko
      </LiquidButton>
    </form>
  );
}
