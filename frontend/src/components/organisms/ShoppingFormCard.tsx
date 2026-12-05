"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormField, LiquidButton, LiquidSelect, PrefixedInput, UnitSelect } from "@/components/atoms";
import { parseQtyNumber } from "@/lib/api";
import {
  blockNonDecimalKey,
  blockNonNumericKey,
  decimalRegisterOptions,
  normalizeUnit,
  numericRegisterOptions,
  shoppingItemSchema,
} from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { ShoppingItem, SupplierItem } from "@/types/pawonai";

type ShoppingFormValues = z.infer<typeof shoppingItemSchema>;

interface ShoppingFormCardProps {
  suppliers: SupplierItem[];
  units: string[];
  editingItem?: ShoppingItem | null;
  onCancelEdit?: () => void;
  onAddUnit: (unit: string) => void;
  onAddItem: (values: ShoppingFormValues & { supplier: string }) => void;
  onManageSuppliers: () => void;
}

export function ShoppingFormCard({
  suppliers,
  units,
  editingItem = null,
  onCancelEdit,
  onAddUnit,
  onAddItem,
  onManageSuppliers,
}: ShoppingFormCardProps) {
  const parsedEditQty = editingItem ? parseQtyNumber(editingItem.qty) : null;
  const availableUnits = Array.from(
    new Set(
      [
        ...units,
        ...(parsedEditQty?.unit ? [parsedEditQty.unit] : []),
      ]
        .map((u) => normalizeUnit(u))
        .filter(Boolean)
    )
  );

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ShoppingFormValues>({
    resolver: zodResolver(shoppingItemSchema),
    defaultValues: {
      name: editingItem?.name ?? "",
      qtyAmount: parsedEditQty?.qty ?? 2,
      unit: parsedEditQty?.unit ?? (units[0] || "kg"),
      estimatedCost: editingItem?.estimatedCost ?? 35000,
      supplier: editingItem?.supplier ?? "",
    },
  });

  const watchedUnit = useWatch({ control, name: "unit" });
  const watchedSupplier = useWatch({ control, name: "supplier" });
  const activeSupplier = watchedSupplier || suppliers[0]?.name || "Pasar Umum";

  const supplierOptions =
    suppliers.length > 0
      ? suppliers.map((s) => ({
          value: s.name,
          label: `${s.name} · ${s.market}`,
        }))
      : [{ value: "Pasar Umum", label: "Pasar Umum" }];

  const submitForm = handleSubmit((data) => {
    const selectedSup = data.supplier?.trim() || suppliers[0]?.name || "Pasar Umum";
    onAddItem({ ...data, supplier: selectedSup });
    if (!editingItem) {
      reset({
        name: "",
        qtyAmount: 2,
        unit: data.unit,
        estimatedCost: 35000,
        supplier: selectedSup,
      });
    }
  });

  return (
    <form data-gsap-item onSubmit={submitForm} className={styles.card}>
      {editingItem && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#0369a1" }}>
            EDIT ITEM BELANJA
          </span>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              style={{
                background: "none",
                border: "none",
                color: "#52647c",
                fontSize: 12,
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              Batal
            </button>
          )}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 0.9fr", gap: 8 }}>
        <FormField label="Nama Bahan" required error={errors.name?.message}>
          <input
            className={styles.inputField}
            placeholder="Misal: Bawang Merah"
            {...register("name")}
          />
        </FormField>
        <FormField label="Estimasi Harga" required error={errors.estimatedCost?.message}>
          <PrefixedInput
            prefix="Rp"
            type="text"
            inputMode="numeric"
            placeholder="35000"
            onKeyDown={blockNonNumericKey}
            {...register("estimatedCost", numericRegisterOptions)}
          />
        </FormField>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <FormField label="Jumlah" required error={errors.qtyAmount?.message}>
          <input
            className={styles.inputField}
            type="text"
            inputMode="decimal"
            placeholder="2"
            onKeyDown={blockNonDecimalKey}
            {...register("qtyAmount", decimalRegisterOptions)}
          />
        </FormField>
        <FormField label="Satuan" required error={errors.unit?.message}>
          <UnitSelect
            value={normalizeUnit(watchedUnit || "kg")}
            onChange={(val) => setValue("unit", normalizeUnit(val), { shouldValidate: true })}
            units={availableUnits}
            onAddUnit={onAddUnit}
            ariaLabel="Satuan belanja"
          />
        </FormField>
      </div>
      <FormField label="Supplier Tujuan" error={errors.supplier?.message}>
        <LiquidSelect
          value={activeSupplier}
          onChange={(val) => setValue("supplier", val, { shouldValidate: true })}
          options={supplierOptions}
          placeholder="Pilih supplier pasar..."
          actionLabel="+ Tambah / Kelola Supplier"
          onAction={onManageSuppliers}
          ariaLabel="Pilih supplier tujuan"
        />
      </FormField>
      <LiquidButton type="submit" variant={editingItem ? "primary" : "glass"}>
        {editingItem ? "Simpan Perubahan Belanja" : "+ Tambah ke Daftar Belanja"}
      </LiquidButton>
    </form>
  );
}
