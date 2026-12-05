"use client";

import type { ReactNode } from "react";
import { BackButton } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";

interface SubScreenHeaderProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  fallbackHref?: string;
  rightSlot?: ReactNode;
}

export function SubScreenHeader({
  title,
  onBack,
  backLabel,
  fallbackHref,
  rightSlot,
}: SubScreenHeaderProps) {
  return (
    <div className={styles.subScreenHeader}>
      <BackButton onClick={onBack} label={backLabel} fallbackHref={fallbackHref} />
      <div style={{ fontSize: 15, fontWeight: 750, color: "#08182e", flex: 1, textAlign: "center" }}>
        {title}
      </div>
      <div style={{ minWidth: 80, display: "flex", justifyContent: "flex-end" }}>{rightSlot}</div>
    </div>
  );
}
