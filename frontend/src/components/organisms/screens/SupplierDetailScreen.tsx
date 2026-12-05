"use client";

import { LiquidButton, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { SupplierItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface SupplierDetailScreenProps {
  supplier: SupplierItem;
  onBack: () => void;
  onDelete: (id: string) => void;
}

export function SupplierDetailScreen({
  supplier,
  onBack,
  onDelete,
}: SupplierDetailScreenProps) {
  const waNumber = supplier.phone.replace(/[^0-9]/g, "").replace(/^0/, "62");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Detail Supplier" onBack={onBack} />

      <div className={styles.card}>
        <div style={{ fontSize: 18, fontWeight: 750, color: "#08182e" }}>{supplier.name}</div>
        <div className={styles.rowLine}>
          <span>Kategori Bahan</span>
          <strong>{supplier.category}</strong>
        </div>
        <div className={styles.rowLine}>
          <span>Lokasi Pasar</span>
          <strong>{supplier.market}</strong>
        </div>
        <div className={styles.rowLine}>
          <span>Nomor WhatsApp</span>
          <strong>{supplier.phone}</strong>
        </div>
      </div>

      <LiquidButton
        variant="primary"
        onClick={() => {
          if (typeof window !== "undefined") {
            window.open(`https://wa.me/${waNumber}`, "_blank", "noopener,noreferrer");
          }
        }}
      >
        Hubungi via WhatsApp
      </LiquidButton>

      <button type="button" className={styles.dangerBtn} onClick={() => onDelete(supplier.id)}>
        <TrashIcon />
        <span>Hapus Supplier</span>
      </button>
    </div>
  );
}
