"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { LiquidButton } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";

gsap.registerPlugin(useGSAP);

interface LiquidConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LiquidConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Ya, Lanjutkan",
  destructive = true,
  onCancel,
  onConfirm,
}: LiquidConfirmDialogProps) {
  const boxRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!open || !boxRef.current) return;
      gsap.fromTo(
        boxRef.current,
        { scale: 0.92, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.28, ease: "power3.out" }
      );
    },
    { dependencies: [open] }
  );

  if (!open) return null;

  return (
    <div className={styles.alertOverlay} onClick={onCancel} role="alertdialog" aria-modal="true" aria-label={title}>
      <div ref={boxRef} className={styles.alertBox} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 16.5, fontWeight: 750, color: "#08182e" }}>{title}</div>
        <div style={{ fontSize: 13, color: "#52647c", lineHeight: 1.45 }}>{message}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
          <LiquidButton variant="glass" onClick={onCancel}>
            Batal
          </LiquidButton>
          {destructive ? (
            <button type="button" className={styles.dangerBtn} onClick={onConfirm}>
              {confirmLabel}
            </button>
          ) : (
            <LiquidButton variant="primary" onClick={onConfirm}>
              {confirmLabel}
            </LiquidButton>
          )}
        </div>
      </div>
    </div>
  );
}
