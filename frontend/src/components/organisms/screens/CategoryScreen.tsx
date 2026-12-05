"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EditIcon, FormField, LiquidButton, SearchInput, TrashIcon } from "@/components/atoms";
import { SubScreenHeader } from "@/components/molecules";
import { categorySchema } from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import type { MenuItem } from "@/types/pawonai";

type CategoryFormValues = z.infer<typeof categorySchema>;

interface CategoryScreenProps {
  categories: string[];
  menus: MenuItem[];
  onBack: () => void;
  onAdd: (name: string) => void;
  onUpdate: (oldName: string, newName: string) => void;
  onDelete: (name: string) => void;
}

export function CategoryScreen({
  categories,
  menus,
  onBack,
  onAdd,
  onUpdate,
  onDelete,
}: CategoryScreenProps) {
  const [search, setSearch] = useState("");
  const [editingName, setEditingName] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: "" },
  });

  const filtered = categories.filter(
    (c) => !search.trim() || c.toLowerCase().includes(search.trim().toLowerCase())
  );

  const startEdit = (cat: string) => {
    setEditingName(cat);
    reset({ name: cat });
  };

  const resetForm = () => {
    setEditingName(null);
    reset({ name: "" });
  };

  const onSubmit = (data: CategoryFormValues) => {
    if (editingName) {
      onUpdate(editingName, data.name);
    } else {
      onAdd(data.name);
    }
    resetForm();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Daftar Kategori Menu" onBack={onBack} />

      <SearchInput placeholder="Cari kategori menu..." value={search} onChange={setSearch} />

      <form onSubmit={handleSubmit(onSubmit)} className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            {editingName ? "EDIT KATEGORI" : "TAMBAH KATEGORI BARU"}
          </span>
          {editingName && (
            <button
              type="button"
              style={{
                background: "none",
                border: "none",
                color: "#52647c",
                fontSize: 12,
                fontWeight: 650,
                cursor: "pointer",
              }}
              onClick={resetForm}
            >
              Batal
            </button>
          )}
        </div>

        <FormField label="Nama Kategori" required error={errors.name?.message}>
          <input
            className={styles.inputField}
            placeholder="Misal: Paket Hemat, Sambal, Minuman"
            {...register("name")}
          />
        </FormField>

        <LiquidButton type="submit" variant="primary">
          {editingName ? "Simpan Perubahan Kategori" : "+ Tambah Kategori"}
        </LiquidButton>
      </form>

      <div className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
          SEMUA KATEGORI ({filtered.length})
        </div>
        {filtered.map((cat) => {
          const count = menus.filter((m) => m.category === cat).length;
          return (
            <div key={cat} className={styles.rowLine}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 650, color: "#08182e" }}>{cat}</div>
                <div style={{ fontSize: 11.5, color: "#52647c" }}>{count} menu menggunakan kategori ini</div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  aria-label={`Edit ${cat}`}
                  onClick={() => startEdit(cat)}
                >
                  <EditIcon />
                </button>
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  style={{ color: "#b91c1c" }}
                  aria-label={`Hapus ${cat}`}
                  onClick={() => onDelete(cat)}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div style={{ fontSize: 13, fontWeight: 600, color: "#52647c", textAlign: "center", padding: "8px 0" }}>
            Kategori tidak ditemukan.
          </div>
        )}
      </div>
    </div>
  );
}
