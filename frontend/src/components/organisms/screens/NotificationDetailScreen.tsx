"use client";

import { LiquidButton, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { NotificationItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface NotificationDetailScreenProps {
  notification: NotificationItem;
  onBack: () => void;
  onToggleRead: (id: string) => void;
  onDelete: (id: string) => void;
}

export function NotificationDetailScreen({
  notification,
  onBack,
  onToggleRead,
  onDelete,
}: NotificationDetailScreenProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Detail Notifikasi" onBack={onBack} />

      <div className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 750, color: "#08182e" }}>{notification.title}</div>
          <span className={`${styles.badge} ${!notification.read ? styles.badgeWarn : ""}`}>
            {notification.read ? "Dibaca" : "Baru"}
          </span>
        </div>

        <div style={{ fontSize: 12, color: "#52647c" }}>{notification.time}</div>

        <div
          style={{
            fontSize: 14,
            lineHeight: 1.55,
            color: "#08182e",
            background: "#f6f8fc",
            padding: 14,
            borderRadius: 16,
          }}
        >
          {notification.message}
        </div>
      </div>

      <LiquidButton variant="glass" onClick={() => onToggleRead(notification.id)}>
        {notification.read ? "Tandai Belum Dibaca" : "Tandai Sudah Dibaca"}
      </LiquidButton>

      <button
        type="button"
        className={styles.dangerBtn}
        onClick={() => onDelete(notification.id)}
      >
        <TrashIcon />
        <span>Hapus Notifikasi</span>
      </button>
    </div>
  );
}
