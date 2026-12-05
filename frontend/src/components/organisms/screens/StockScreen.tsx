"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EditIcon, FormField, LiquidButton, SearchInput, SegmentedControl, TrashIcon, UnitSelect } from "@/components/atoms";
import { useInfiniteList } from "@/lib/useInfiniteList";
import {
  blockNonNumericKey,
  createId,
  numericRegisterOptions,
  stockSchema,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { StockItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

type StockFormValues = z.infer<typeof stockSchema>;

interface StockScreenProps {
  stocks: StockItem[];
  units: string[];
  onAddUnit: (unit: string) => void;
  onBack: () => void;
  onSaveStock: (item: StockItem) => void;
  onDeleteStock: (id: string) => void;
  onAddToShopping?: (item: StockItem) => void;
}

export function StockScreen({
  stocks,
  units,
  onAddUnit,
  onBack,
  onSaveStock,
  onDeleteStock,
  onAddToShopping,
}: StockScreenProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "ok">("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StockFormValues>({
    resolver: zodResolver(stockSchema),
    defaultValues: { name: "", qtyNum: 5, unit: units[0] || "kg", minThreshold: 2 },
  });

  const watchedUnit = useWatch({ control, name: "unit" });

  const filtered = stocks.filter((s) => {
    const isLow = s.qtyNum <= s.minThreshold;
    if (filter === "low" && !isLow) return false;
    if (filter === "ok" && isLow) return false;
    if (search.trim() && !s.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const { visibleItems, hasMore, sentinelRef } = useInfiniteList(filtered, 5);

  const startEdit = (s: StockItem) => {
    setEditingId(s.id);
    reset({ name: s.name, qtyNum: s.qtyNum, unit: s.unit, minThreshold: s.minThreshold });
  };

  const resetForm = () => {
    setEditingId(null);
    reset({ name: "", qtyNum: 5, unit: "kg", minThreshold: 2 });
  };

  const onSubmit = (data: StockFormValues) => {
    onSaveStock({
      id: editingId || createId("st"),
      ...data,
    });
    resetForm();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Stok Bahan Dapur" onBack={onBack} />

      <SearchInput
        placeholder="Cari bahan dapur..."
        value={search}
        onChange={setSearch}
      />

      <SegmentedControl
        ariaLabel="Filter stok"
        fullWidth
        value={filter}
        onChange={setFilter}
        options={[
          { id: "all", label: `Semua (${stocks.length})` },
          { id: "low", label: "Menipis" },
          { id: "ok", label: "Aman" },
        ]}
      />

      <form onSubmit={handleSubmit(onSubmit)} className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            {editingId ? "EDIT STOK BAHAN" : "TAMBAH STOK BARU"}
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
        <FormField label="Nama Bahan" required error={errors.name?.message}>
          <input className={styles.inputField} placeholder="Misal: Bawang Merah" {...register("name")} />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.9fr", gap: 6 }}>
          <FormField label="Jumlah" required error={errors.qtyNum?.message}>
            <input
              className={styles.inputField}
              type="text"
              inputMode="numeric"
              placeholder="5"
              onKeyDown={blockNonNumericKey}
              {...register("qtyNum", numericRegisterOptions)}
            />
          </FormField>
          <FormField label="Satuan" required error={errors.unit?.message}>
            <UnitSelect
              value={watchedUnit || "kg"}
              onChange={(val) => setValue("unit", val, { shouldValidate: true })}
              units={units}
              onAddUnit={onAddUnit}
              ariaLabel="Satuan stok"
            />
          </FormField>
          <FormField label="Batas Min" required error={errors.minThreshold?.message}>
            <input
              className={styles.inputField}
              type="text"
              inputMode="numeric"
              placeholder="2"
              onKeyDown={blockNonNumericKey}
              {...register("minThreshold", numericRegisterOptions)}
            />
          </FormField>
        </div>
        <LiquidButton type="submit" variant="primary">
          {editingId ? "Simpan Perubahan Stok" : "+ Simpan Stok"}
        </LiquidButton>
      </form>

      <div className={styles.card}>
        {visibleItems.length === 0 ? (
          <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 12 }}>
            {filter === "low"
              ? "Semua stok bahan masih aman di atas batas minimal."
              : "Tidak ada stok bahan yang cocok."}
          </div>
        ) : (
          visibleItems.map((s) => {
          const isLow = s.qtyNum <= s.minThreshold;
          return (
            <div key={s.id} className={styles.rowLine}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 650 }}>{s.name}</div>
                <div style={{ fontSize: 11.5, color: isLow ? "#b45309" : "#047857", fontWeight: 600 }}>
                  {s.qtyNum} {s.unit} · {isLow ? `Menipis (min ${s.minThreshold})` : "Aman"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                {isLow && onAddToShopping && (
                  <button
                    type="button"
                    onClick={() => onAddToShopping(s)}
                    className={styles.badge}
                    style={{
                      cursor: "pointer",
                      border: "1px solid rgba(14, 165, 233, 0.35)",
                      background: "rgba(14, 165, 233, 0.12)",
                      color: "#0369a1",
                      fontSize: 11,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    + Belanja
                  </button>
                )}
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  aria-label={`Edit ${s.name}`}
                  onClick={() => startEdit(s)}
                >
                  <EditIcon />
                </button>
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  style={{ color: "#b91c1c" }}
                  aria-label={`Hapus ${s.name}`}
                  onClick={() => onDeleteStock(s.id)}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          );
        })
        )}
        {hasMore && (
          <div ref={sentinelRef} className={styles.infiniteSentinel}>
            Memuat stok lainnya...
          </div>
        )}
      </div>
    </div>
  );
}
