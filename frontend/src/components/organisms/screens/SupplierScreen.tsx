"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EditIcon, FormField, LiquidButton, PrefixedInput, SearchInput, TrashIcon } from "@/components/atoms";
import { useInfiniteList } from "@/lib/useInfiniteList";
import {
  blockNonPhoneKey,
  createId,
  phoneRegisterOptions,
  supplierSchema,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { SupplierItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

type SupplierFormValues = z.infer<typeof supplierSchema>;

interface SupplierScreenProps {
  suppliers: SupplierItem[];
  defaultMarket: string;
  onBack: () => void;
  onSaveSupplier: (sup: SupplierItem) => void;
  onDeleteSupplier: (id: string) => void;
  onSelect: (sup: SupplierItem) => void;
}

export function SupplierScreen({
  suppliers,
  defaultMarket,
  onBack,
  onSaveSupplier,
  onDeleteSupplier,
  onSelect,
}: SupplierScreenProps) {
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: { name: "", category: "Bahan Dapur", market: defaultMarket, phone: "" },
  });

  const filtered = suppliers.filter(
    (s) =>
      !search.trim() ||
      `${s.name} ${s.category} ${s.market}`.toLowerCase().includes(search.trim().toLowerCase())
  );
  const { visibleItems, hasMore, sentinelRef } = useInfiniteList(filtered, 5);

  const startEdit = (sup: SupplierItem) => {
    setEditingId(sup.id);
    reset({ name: sup.name, category: sup.category, market: sup.market, phone: sup.phone });
  };

  const resetForm = () => {
    setEditingId(null);
    reset({ name: "", category: "Bahan Dapur", market: defaultMarket, phone: "" });
  };

  const onSubmit = (data: SupplierFormValues) => {
    onSaveSupplier({
      id: editingId || createId("sup"),
      ...data,
    });
    resetForm();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Daftar Supplier Pasar" onBack={onBack} />

      <SearchInput
        placeholder="Cari nama supplier, bahan, atau pasar..."
        value={search}
        onChange={setSearch}
      />

      <form onSubmit={handleSubmit(onSubmit)} className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            {editingId ? "EDIT SUPPLIER" : "TAMBAH SUPPLIER"}
          </span>
          {editingId && (
            <button
              type="button"
              style={{ background: "none", border: "none", color: "#52647c", fontSize: 12, fontWeight: 650, cursor: "pointer" }}
              onClick={resetForm}
            >
              Batal
            </button>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <FormField label="Nama Supplier" required error={errors.name?.message}>
            <input className={styles.inputField} placeholder="Misal: Pak Slamet" {...register("name")} />
          </FormField>
          <FormField label="Kategori Barang" required error={errors.category?.message}>
            <input
              className={styles.inputField}
              placeholder="Sayur, Ayam"
              {...register("category")}
            />
          </FormField>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <FormField label="Pasar" required error={errors.market?.message}>
            <input className={styles.inputField} placeholder="Pasar Beringharjo" {...register("market")} />
          </FormField>
          <FormField label="No. WhatsApp" required error={errors.phone?.message}>
            <PrefixedInput
              prefix="+62"
              type="tel"
              inputMode="tel"
              placeholder="812..."
              onKeyDown={blockNonPhoneKey}
              {...register("phone", phoneRegisterOptions)}
            />
          </FormField>
        </div>
        <LiquidButton type="submit" variant="primary">
          {editingId ? "Simpan Perubahan Supplier" : "+ Tambah Supplier"}
        </LiquidButton>
      </form>

      <div className={styles.card}>
        {visibleItems.map((sup) => (
          <div key={sup.id} className={styles.rowLine}>
            <button
              type="button"
              style={{ flex: 1, background: "transparent", border: "none", padding: 0, textAlign: "left", cursor: "pointer" }}
              onClick={() => onSelect(sup)}
            >
              <div style={{ fontSize: 14, fontWeight: 650, color: "#08182e" }}>
                {sup.name} · <span style={{ color: "#083d62" }}>{sup.category}</span>
              </div>
              <div style={{ fontSize: 11.5, color: "#52647c" }}>
                {sup.market} · {sup.phone}
              </div>
            </button>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                type="button"
                className={styles.smallIconBtn}
                aria-label={`Edit ${sup.name}`}
                onClick={() => startEdit(sup)}
              >
                <EditIcon />
              </button>
              <button
                type="button"
                className={styles.smallIconBtn}
                style={{ color: "#b91c1c" }}
                aria-label={`Hapus ${sup.name}`}
                onClick={() => onDeleteSupplier(sup.id)}
              >
                <TrashIcon />
              </button>
            </div>
          </div>
        ))}
        {hasMore && (
          <div ref={sentinelRef} className={styles.infiniteSentinel}>
            Memuat supplier lainnya...
          </div>
        )}
      </div>
    </div>
  );
}
