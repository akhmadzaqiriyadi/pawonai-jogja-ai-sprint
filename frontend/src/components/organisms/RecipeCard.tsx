"use client";

import { EditIcon, LiquidButton, PotIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, formatRp, type MenuItem } from "@/types/pawonai";

interface RecipeCardProps {
  menu: MenuItem;
  onInspect: (menu: MenuItem) => void;
  onEdit: (menu: MenuItem) => void;
}

export function RecipeCard({ menu, onInspect, onEdit }: RecipeCardProps) {
  const margin = calcMarginPercent(menu.hpp, menu.sellPrice);
  const warn = margin < 45;

  return (
    <article data-gsap-item className={styles.card}>
      <div className={styles.menuCardTop}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div className={styles.menuIconBox}>
            <PotIcon />
          </div>
          <div>
            <div className={styles.menuName}>{menu.name}</div>
            <div className={styles.menuSub}>{menu.category}</div>
          </div>
        </div>
        <span className={`${styles.badge} ${warn ? styles.badgeWarn : ""}`}>+{margin}%</span>
      </div>

      <div className={styles.priceGrid}>
        <div>
          <div className={styles.priceLabel}>HPP / Porsi</div>
          <div className={styles.priceVal}>{formatRp(menu.hpp)}</div>
        </div>
        <div>
          <div className={styles.priceLabel}>Harga Jual</div>
          <div className={styles.priceVal}>{formatRp(menu.sellPrice)}</div>
        </div>
      </div>

      <div className={styles.progressTrack} aria-label={`Margin ${margin}%`}>
        <div
          className={`${styles.progressFill} ${warn ? styles.progressFillWarn : ""}`}
          style={{ width: `${Math.min(100, margin)}%` }}
        />
      </div>

      <div className={styles.cardFooterBtns}>
        <LiquidButton variant="glass" onClick={() => onInspect(menu)}>
          Detail Bahan
        </LiquidButton>
        <LiquidButton variant="primary" onClick={() => onEdit(menu)}>
          <EditIcon />
          <span>Edit Menu</span>
        </LiquidButton>
      </div>
    </article>
  );
}
