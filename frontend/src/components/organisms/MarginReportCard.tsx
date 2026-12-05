"use client";

import { LiquidButton } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import { formatRp } from "@/types/pawonai";

interface MarginReportCardProps {
  monthlyProfit: number;
  fluctuationAlert: string;
  onExportClick: () => void;
}

export function MarginReportCard({
  monthlyProfit,
  fluctuationAlert,
  onExportClick,
}: MarginReportCardProps) {
  return (
    <div data-gsap-item className={styles.card}>
      <div className={styles.rowLine}>
        <span>Estimasi Laba Bersih Bulan Ini</span>
        <strong>{formatRp(monthlyProfit)}</strong>
      </div>
      <div
        className={styles.rowLine}
        style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 6 }}
      >
        <span style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>
          Bahan Fluktuatif
        </span>
        <strong
          style={{
            color: "#b45309",
            whiteSpace: "normal",
            flex: "1 1 180px",
            minWidth: 0,
            textAlign: "right",
            lineHeight: 1.4,
          }}
        >
          {fluctuationAlert}
        </strong>
      </div>
      <LiquidButton variant="primary" onClick={onExportClick}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Export Laporan SiBakul DIY</span>
      </LiquidButton>
    </div>
  );
}
