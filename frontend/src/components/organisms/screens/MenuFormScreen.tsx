"use client";

import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FormField, LiquidButton, LiquidSelect, PrefixedInput, TrashIcon, UnitSelect } from "@/components/atoms";
import {
  blockNonDecimalKey,
  blockNonNumericKey,
  convertUnitQty,
  createId,
  decimalRegisterOptions,
  getFirstFormError,
  normalizeUnit,
  numericRegisterOptions,
  sanitizeDecimalInput,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, formatRp, type MasterIngredient, type MenuItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

const menuEditorSchema = z.object({
  name: z.string().trim().min(2, "Nama menu minimal 2 karakter"),
  category: z.string().trim().min(1, "Kategori wajib dipilih"),
  sellPrice: z.number().min(1000, "Harga jual minimal Rp 1.000"),
  ingredients: z
    .array(
      z.object({
        item: z.string().trim().min(1, "Nama bahan resep wajib diisi"),
        qtyAmount: z.number().gt(0, "Takaran harus lebih dari 0"),
        unit: z.string().trim().min(1, "Satuan bahan wajib dipilih"),
        cost: z.number().min(0, "Biaya bahan tidak boleh negatif"),
      })
    )
    .min(1, "Minimal harus ada 1 bahan resep"),
});

type MenuEditorValues = z.infer<typeof menuEditorSchema>;

function parseQtyParts(raw: string, fallbackUnit = "gr"): { qtyAmount: number; unit: string } {
  const match = raw.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!match) return { qtyAmount: 1, unit: normalizeUnit(fallbackUnit) };
  const parsed = Number(match[1].replace(",", "."));
  return {
    qtyAmount: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
    unit: normalizeUnit(match[2]?.trim() || fallbackUnit),
  };
}

interface MenuFormScreenProps {
  initialMenu?: MenuItem | null;
  categories?: string[];
  units?: string[];
  masterIngredients?: MasterIngredient[];
  onAddCategory?: (name: string) => void;
  onAddUnit?: (unit: string) => void;
  onBack: () => void;
  onSave: (menu: MenuItem) => void;
  onDelete?: (id: string) => void;
}

export function MenuFormScreen({
  initialMenu,
  categories = ["Menu Utama", "Lauk", "Sayur", "Minuman", "Cemilan"],
  units = ["kg", "gr", "ons", "liter", "ml", "butir", "ekor", "ikat", "pak", "bungkus", "porsi", "buah"],
  masterIngredients = [],
  onAddCategory,
  onAddUnit,
  onBack,
  onSave,
  onDelete,
}: MenuFormScreenProps) {
  const [newCategory, setNewCategory] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<MenuEditorValues>({
    resolver: zodResolver(menuEditorSchema),
    defaultValues: {
      name: initialMenu?.name || "",
      category: initialMenu?.category || categories[0] || "Menu Utama",
      sellPrice: initialMenu?.sellPrice || 18000,
      ingredients: initialMenu?.ingredients?.length
        ? initialMenu.ingredients.map((ing) => ({
            item: ing.item,
            ...parseQtyParts(ing.qty, "gr"),
            cost: ing.cost,
          }))
        : [{ item: "Bahan Utama", qtyAmount: 1, unit: "porsi", cost: 8000 }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "ingredients" });

  const watchedIngredients = useWatch({ control, name: "ingredients" });
  const watchedSellPrice = useWatch({ control, name: "sellPrice" });
  const watchedCategory = useWatch({ control, name: "category" });

  const computedHpp = (watchedIngredients || []).reduce(
    (acc, ing) => acc + (Number(ing?.cost) || 0),
    0
  );
  const margin = calcMarginPercent(computedHpp, Number(watchedSellPrice) || 0);

  const normalizedUnits = Array.from(
    new Set(units.map((u) => normalizeUnit(u)).filter(Boolean))
  );

  const recalculateMasterCost = (idx: number, nextQty: number, nextUnit: string) => {
    const itemName = watchedIngredients?.[idx]?.item || "";
    const matched = masterIngredients.find(
      (m) => m.name.trim().toLowerCase() === itemName.trim().toLowerCase()
    );
    if (!matched) return;
    const convertedQty = convertUnitQty(nextQty, nextUnit, matched.unit);
    const nextCost = Math.max(0, Math.round(convertedQty * matched.pricePerUnit));
    setValue(`ingredients.${idx}.cost`, nextCost, { shouldValidate: true });
  };

  const handleCreateCategory = () => {
    const clean = newCategory.trim();
    if (!clean) return;
    onAddCategory?.(clean);
    setValue("category", clean, { shouldValidate: true });
    setNewCategory("");
    setShowNewCategory(false);
  };

  const onSubmit = (data: MenuEditorValues) => {
    const finalHpp = data.ingredients.reduce((acc, i) => acc + i.cost, 0);
    onSave({
      id: initialMenu?.id || createId("menu"),
      name: data.name,
      category: data.category,
      hpp: finalHpp,
      sellPrice: data.sellPrice,
      ingredients: data.ingredients.map((i) => ({
        item: i.item,
        qty: `${i.qtyAmount} ${i.unit}`,
        cost: i.cost,
      })),
    });
  };

  const errorMessage =
    getFirstFormError(errors as Record<string, { message?: string } | undefined>) ||
    (Array.isArray(errors.ingredients)
      ? errors.ingredients.find(Boolean)?.item?.message ||
        errors.ingredients.find(Boolean)?.qtyAmount?.message ||
        errors.ingredients.find(Boolean)?.unit?.message ||
        errors.ingredients.find(Boolean)?.cost?.message ||
        null
      : null);

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <SubScreenHeader
        title={initialMenu ? "Edit Menu & Resep" : "Tambah Menu Baru"}
        onBack={onBack}
      />

      <div className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>INFORMASI MENU</div>
        <FormField label="Nama Menu" required error={errors.name?.message}>
          <input
            className={styles.inputField}
            placeholder="Misal: Soto Ayam Kampung"
            {...register("name")}
          />
        </FormField>
        <FormField label="Harga Jual" required error={errors.sellPrice?.message}>
          <PrefixedInput
            prefix="Rp"
            type="text"
            inputMode="numeric"
            placeholder="18000"
            onKeyDown={blockNonNumericKey}
            {...register("sellPrice", numericRegisterOptions)}
          />
        </FormField>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "#52647c" }}>KATEGORI MENU</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {categories.map((cat) => {
              const active = watchedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setValue("category", cat, { shouldValidate: true })}
                  className={styles.badge}
                  style={{
                    cursor: "pointer",
                    border: active ? "1.5px solid #083d62" : "1px solid rgba(15,23,42,0.12)",
                    background: active ? "#083d62" : "rgba(255,255,255,0.85)",
                    color: active ? "#ffffff" : "#08182e",
                    padding: "6px 11px",
                    fontSize: 12,
                  }}
                >
                  {cat}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNewCategory((v) => !v)}
              className={styles.badge}
              style={{
                cursor: "pointer",
                border: "1px dashed #083d62",
                background: "transparent",
                color: "#083d62",
                padding: "6px 11px",
                fontSize: 12,
              }}
            >
              {showNewCategory ? "Batal" : "+ Tambah Kategori"}
            </button>
          </div>
          {showNewCategory && (
            <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
              <input
                className={styles.inputField}
                placeholder="Nama kategori baru (misal: Paket Hemat)"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <LiquidButton
                variant="primary"
                onClick={handleCreateCategory}
                disabled={!newCategory.trim()}
              >
                Simpan
              </LiquidButton>
            </div>
          )}
        </div>

        <div className={styles.priceGrid}>
          <div>
            <div className={styles.priceLabel}>Total HPP Otomatis</div>
            <div className={styles.priceVal}>{formatRp(computedHpp)}</div>
          </div>
          <div>
            <div className={styles.priceLabel}>Estimasi Margin</div>
            <div className={styles.priceVal} style={{ color: margin >= 45 ? "#047857" : "#b45309" }}>
              {margin}%
            </div>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            KOMPOSISI BAHAN ({fields.length})
          </span>
          <LiquidButton
            variant="glass"
            style={{ minHeight: 34, padding: "6px 12px", fontSize: 12 }}
            onClick={() => append({ item: "", qtyAmount: 100, unit: "gr", cost: 2000 })}
          >
            + Baris Bahan
          </LiquidButton>
        </div>

        {fields.map((field, idx) => (
          <div
            key={field.id}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              paddingBottom: 10,
              borderBottom: "1px dashed rgba(15,23,42,0.08)",
            }}
          >
            {masterIngredients.length > 0 && (
              <FormField label="Ambil dari Master Bahan">
                <LiquidSelect
                  value={
                    masterIngredients.find(
                      (m) => m.name.toLowerCase() === (watchedIngredients?.[idx]?.item || "").toLowerCase()
                    )?.id || ""
                  }
                  placeholder="Pilih dari Master Bahan (opsional)..."
                  options={masterIngredients.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${formatRp(m.pricePerUnit)}/${m.unit})`,
                  }))}
                  onChange={(selectedId) => {
                    const found = masterIngredients.find((m) => m.id === selectedId);
                    if (!found) return;
                    const normUnit = normalizeUnit(found.unit);
                    setValue(`ingredients.${idx}.item`, found.name, { shouldValidate: true });
                    setValue(`ingredients.${idx}.unit`, normUnit, { shouldValidate: true });
                    setValue(`ingredients.${idx}.qtyAmount`, 1, { shouldValidate: true });
                    setValue(`ingredients.${idx}.cost`, found.pricePerUnit, { shouldValidate: true });
                  }}
                  ariaLabel={`Pilih master bahan ${idx + 1}`}
                />
              </FormField>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "end" }}>
              <FormField label={`Bahan #${idx + 1}`} required error={errors.ingredients?.[idx]?.item?.message}>
                <input
                  className={styles.inputField}
                  placeholder="Nama bahan"
                  {...register(`ingredients.${idx}.item`)}
                />
              </FormField>
              <button
                type="button"
                className={styles.smallIconBtn}
                style={{ color: "#b91c1c" }}
                aria-label="Hapus baris bahan"
                onClick={() => {
                  if (fields.length > 1) remove(idx);
                }}
              >
                <TrashIcon />
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "0.8fr 0.9fr 1fr", gap: 6 }}>
              <FormField label="Qty" required error={errors.ingredients?.[idx]?.qtyAmount?.message}>
                <input
                  className={styles.inputField}
                  type="text"
                  inputMode="decimal"
                  placeholder="0.2"
                  onKeyDown={blockNonDecimalKey}
                  {...register(`ingredients.${idx}.qtyAmount`, {
                    ...decimalRegisterOptions,
                    onChange: (e: { target: HTMLInputElement }) => {
                      e.target.value = sanitizeDecimalInput(e.target.value);
                      const parsedQty = Number(e.target.value);
                      if (Number.isFinite(parsedQty) && parsedQty >= 0) {
                        recalculateMasterCost(idx, parsedQty, watchedIngredients?.[idx]?.unit || "gr");
                      }
                    },
                  })}
                />
              </FormField>
              <FormField label="Satuan" required error={errors.ingredients?.[idx]?.unit?.message}>
                <UnitSelect
                  value={normalizeUnit(watchedIngredients?.[idx]?.unit || "gr")}
                  onChange={(val) => {
                    const normVal = normalizeUnit(val);
                    setValue(`ingredients.${idx}.unit`, normVal, { shouldValidate: true });
                    recalculateMasterCost(
                      idx,
                      Number(watchedIngredients?.[idx]?.qtyAmount) || 0,
                      normVal
                    );
                  }}
                  units={normalizedUnits}
                  onAddUnit={onAddUnit}
                  ariaLabel={`Satuan bahan ${idx + 1}`}
                />
              </FormField>
              <FormField label="Biaya" required error={errors.ingredients?.[idx]?.cost?.message}>
                {(() => {
                  const isMasterLinked = masterIngredients.some(
                    (m) =>
                      m.name.trim().toLowerCase() ===
                      (watchedIngredients?.[idx]?.item || "").trim().toLowerCase()
                  );
                  return (
                    <PrefixedInput
                      prefix="Rp"
                      type="text"
                      inputMode="numeric"
                      placeholder="2000"
                      readOnly={isMasterLinked}
                      title={
                        isMasterLinked
                          ? "Biaya dihitung otomatis dari Qty × Harga Master Bahan"
                          : undefined
                      }
                      style={
                        isMasterLinked
                          ? { background: "rgba(148, 163, 184, 0.14)", color: "#475569" }
                          : undefined
                      }
                      onKeyDown={isMasterLinked ? undefined : blockNonNumericKey}
                      {...register(`ingredients.${idx}.cost`, numericRegisterOptions)}
                    />
                  );
                })()}
              </FormField>
            </div>
          </div>
        ))}
      </div>

      {errorMessage && (
        <div style={{ fontSize: 12.5, fontWeight: 600, color: "#b91c1c", padding: "0 4px" }}>
          {errorMessage}
        </div>
      )}

      <LiquidButton type="submit" variant="primary">
        {initialMenu ? "Simpan Perubahan Menu" : "Tambah Menu ke Dapur"}
      </LiquidButton>

      {initialMenu && onDelete && (
        <button type="button" className={styles.dangerBtn} onClick={() => onDelete(initialMenu.id)}>
          Hapus Menu Ini
        </button>
      )}
    </form>
  );
}
