"use client";

import { EditIcon, LiquidButton, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, formatRp, type MenuItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface MenuDetailScreenProps {
  menu: MenuItem;
  targetMargin: number;
  onBack: () => void;
  onEdit: (menu: MenuItem) => void;
  onDelete: (id: string) => void;
}

export function MenuDetailScreen({
  menu,
  targetMargin,
  onBack,
  onEdit,
  onDelete,
}: MenuDetailScreenProps) {
  const margin = calcMarginPercent(menu.hpp, menu.sellPrice);
  const profitPerPortion = menu.sellPrice - menu.hpp;
  const isWarn = margin < targetMargin;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Detail Menu" onBack={onBack} />

      <div className={styles.card}>
        <div className={styles.menuCardTop}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 750 }}>{menu.name}</div>
            <div className={styles.menuSub}>{menu.category}</div>
          </div>
          <span className={`${styles.badge} ${isWarn ? styles.badgeWarn : ""}`}>
            +{margin}%
          </span>
        </div>

        <div className={styles.priceGrid}>
          <div>
            <div className={styles.priceLabel}>Total HPP</div>
            <div className={styles.priceVal}>{formatRp(menu.hpp)}</div>
          </div>
          <div>
            <div className={styles.priceLabel}>Harga Jual</div>
            <div className={styles.priceVal}>{formatRp(menu.sellPrice)}</div>
          </div>
        </div>

        <div className={styles.rowLine}>
          <span>Laba per Porsi</span>
          <strong style={{ color: "#047857" }}>{formatRp(profitPerPortion)}</strong>
        </div>
      </div>

      <div className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
          KOMPOSISI BAHAN ({menu.ingredients.length})
        </div>
        {menu.ingredients.map((ing) => (
          <div key={ing.item} className={styles.rowLine}>
            <span>
              {ing.item} ({ing.qty})
            </span>
            <strong>{formatRp(ing.cost)}</strong>
          </div>
        ))}
      </div>

      <LiquidButton variant="primary" onClick={() => onEdit(menu)}>
        <EditIcon />
        <span>Edit Menu & Komposisi</span>
      </LiquidButton>

      <button type="button" className={styles.dangerBtn} onClick={() => onDelete(menu.id)}>
        <TrashIcon />
        <span>Hapus Menu</span>
      </button>
    </div>
  );
}
