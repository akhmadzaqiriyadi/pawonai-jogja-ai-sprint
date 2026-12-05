"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EditIcon, FormField, LiquidButton, PrefixedInput, SearchInput, SegmentedControl, TrashIcon, UnitSelect } from "@/components/atoms";
import { useInfiniteList } from "@/lib/useInfiniteList";
import {
  blockNonNumericKey,
  createId,
  ingredientSchema,
  numericRegisterOptions,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import { formatRp, type MasterIngredient } from "@/types/pawonai";

type IngredientFormValues = z.infer<typeof ingredientSchema>;

interface MasterIngredientCardProps {
  ingredients: MasterIngredient[];
  units: string[];
  onAddUnit: (unit: string) => void;
  onSaveIngredient: (ing: MasterIngredient) => void;
  onDeleteIngredient: (id: string) => void;
}

export function MasterIngredientCard({
  ingredients,
  units,
  onAddUnit,
  onSaveIngredient,
  onDeleteIngredient,
}: MasterIngredientCardProps) {
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [trend, setTrend] = useState<"naik" | "stabil" | "turun">("stabil");

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IngredientFormValues>({
    resolver: zodResolver(ingredientSchema),
    defaultValues: { name: "", unit: units[0] || "kg", pricePerUnit: 25000 },
  });

  const watchedUnit = useWatch({ control, name: "unit" });

  const filtered = ingredients.filter(
    (ing) => !search.trim() || ing.name.toLowerCase().includes(search.trim().toLowerCase())
  );
  const { visibleItems, hasMore, sentinelRef } = useInfiniteList(filtered, 5);

  const startEdit = (ing: MasterIngredient) => {
    setEditingId(ing.id);
    setTrend(ing.trend);
    reset({ name: ing.name, unit: ing.unit, pricePerUnit: ing.pricePerUnit });
  };

  const resetForm = () => {
    setEditingId(null);
    setTrend("stabil");
    reset({ name: "", unit: "kg", pricePerUnit: 25000 });
  };

  const onSubmit = (data: IngredientFormValues) => {
    onSaveIngredient({
      id: editingId || createId("ing"),
      ...data,
      trend,
    });
    resetForm();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div data-gsap-item>
        <SearchInput
          placeholder="Cari bahan baku..."
          value={search}
          onChange={setSearch}
        />
      </div>

      <form data-gsap-item onSubmit={handleSubmit(onSubmit)} className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            {editingId ? "EDIT BAHAN BAKU" : "TAMBAH BAHAN BAKU"}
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

        <FormField label="Nama Bahan Baku" required error={errors.name?.message}>
          <input className={styles.inputField} placeholder="Misal: Cabai Merah Keriting" {...register("name")} />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.15fr", gap: 8 }}>
          <FormField label="Satuan" required error={errors.unit?.message}>
            <UnitSelect
              value={watchedUnit || "kg"}
              onChange={(val) => setValue("unit", val, { shouldValidate: true })}
              units={units}
              onAddUnit={onAddUnit}
              ariaLabel="Satuan bahan baku"
            />
          </FormField>
          <FormField label="Harga Satuan" required error={errors.pricePerUnit?.message}>
            <PrefixedInput
              prefix="Rp"
              type="text"
              inputMode="numeric"
              placeholder="25000"
              onKeyDown={blockNonNumericKey}
              {...register("pricePerUnit", numericRegisterOptions)}
            />
          </FormField>
        </div>

        <FormField label="Tren Harga">
          <SegmentedControl
            ariaLabel="Tren harga"
            fullWidth
            value={trend}
            onChange={setTrend}
            options={[
              { id: "stabil", label: "Stabil" },
              { id: "naik", label: "Naik" },
              { id: "turun", label: "Turun" },
            ]}
          />
        </FormField>

        <LiquidButton type="submit" variant="primary">
          {editingId ? "Simpan Perubahan Bahan" : "+ Tambah Bahan Baku"}
        </LiquidButton>
      </form>

      <div data-gsap-item className={styles.card}>
        {visibleItems.map((ing) => (
          <div key={ing.id} className={styles.rowLine}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 650 }}>{ing.name}</div>
              <div style={{ fontSize: 11.5, color: "#52647c" }}>
                {formatRp(ing.pricePerUnit)} / {ing.unit} ·{" "}
                <span style={{ color: ing.trend === "naik" ? "#b45309" : "#047857", fontWeight: 650 }}>
                  {ing.trend === "naik" ? "Naik" : ing.trend === "turun" ? "Turun" : "Stabil"}
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                type="button"
                className={styles.smallIconBtn}
                aria-label={`Edit ${ing.name}`}
                onClick={() => startEdit(ing)}
              >
                <EditIcon />
              </button>
              <button
                type="button"
                className={styles.smallIconBtn}
                style={{ color: "#b91c1c" }}
                aria-label={`Hapus ${ing.name}`}
                onClick={() => onDeleteIngredient(ing.id)}
              >
                <TrashIcon />
              </button>
            </div>
          </div>
        ))}
        {hasMore && (
          <div ref={sentinelRef} className={styles.infiniteSentinel}>
            Memuat bahan lainnya...
          </div>
        )}
      </div>
    </div>
  );
}
