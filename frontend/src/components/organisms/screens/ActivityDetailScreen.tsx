"use client";

import { ActivityBadges, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { ActivityLogItem } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface ActivityDetailScreenProps {
  activity: ActivityLogItem;
  onBack: () => void;
  onDelete?: (id: string) => void;
}

export function ActivityDetailScreen({ activity, onBack, onDelete }: ActivityDetailScreenProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Detail Aktivitas" onBack={onBack} />

      <div className={styles.card}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <ActivityBadges type={activity.type} title={activity.title} />
          <div style={{ fontSize: 17, fontWeight: 750, color: "#08182e" }}>{activity.title}</div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            padding: "9px 0",
            borderBottom: "1px dashed rgba(8, 61, 98, 0.1)",
          }}
        >
          <span style={{ fontSize: 12.5, color: "#52647c" }}>Ringkasan</span>
          <strong style={{ fontSize: 14, color: "#08182e", lineHeight: 1.45, wordBreak: "break-word" }}>
            {activity.detail}
          </strong>
        </div>
        <div className={styles.rowLine}>
          <span>Waktu Tercatat</span>
          <strong>{activity.time}</strong>
        </div>
        <div className={styles.rowLine}>
          <span>ID Log</span>
          <span
            style={{
              fontSize: 12,
              color: "#52647c",
              textAlign: "right",
              wordBreak: "break-all",
            }}
          >
            {activity.id}
          </span>
        </div>
      </div>

      {onDelete && (
        <button type="button" className={styles.dangerBtn} onClick={() => onDelete(activity.id)}>
          <TrashIcon />
          <span>Hapus Log Aktivitas</span>
        </button>
      )}
    </div>
  );
}
