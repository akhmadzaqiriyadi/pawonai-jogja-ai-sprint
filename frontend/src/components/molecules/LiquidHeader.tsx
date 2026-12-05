"use client";

import { useEffect, useState } from "react";
import { BellIcon, PlusIcon } from "@/components/atoms";
import { triggerSpringPress } from "@/lib/animations";
import styles from "@/styles/pawonai.module.css";

interface LiquidHeaderProps {
  title?: string;
  greeting?: string;
  timeWib?: string;
  isSimulatedTime?: boolean;
  unreadCount?: number;
  onNotifClick: () => void;
  onAddClick: () => void;
}

function getTimeLabel(hour: number): string {
  if (hour >= 5 && hour < 11) return "Pagi";
  if (hour >= 11 && hour < 15) return "Siang";
  if (hour >= 15 && hour < 18) return "Sore";
  return "Malam";
}

export function LiquidHeader({
  title = "Ibu Sari",
  greeting,
  timeWib,
  isSimulatedTime = false,
  unreadCount = 0,
  onNotifClick,
  onAddClick,
}: LiquidHeaderProps) {
  const [timeLabel, setTimeLabel] = useState("");

  useEffect(() => {
    const update = () => setTimeLabel(getTimeLabel(new Date().getHours()));
    const raf = requestAnimationFrame(update);
    const interval = setInterval(update, 60_000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(interval);
    };
  }, []);

  const shortName = title.trim().split(/\s+/).slice(-1)[0] || title;
  const greetingPrefix = greeting?.trim() || (timeLabel ? `Halo ${timeLabel}` : "Halo");

  return (
    <header className={styles.floatingHeader}>
      <div className={styles.glassCapsule} style={{ cursor: "default", padding: "0 16px" }}>
        <span
          style={{
            position: "relative",
            zIndex: 2,
            fontSize: 14.5,
            fontWeight: 750,
            letterSpacing: "-0.015em",
            color: "#08182e",
            lineHeight: 1,
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>{`${greetingPrefix}, ${shortName} 👋`}</span>
          {isSimulatedTime && timeWib ? (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: "#0369a1",
                background: "rgba(14, 165, 233, 0.14)",
                padding: "2px 6px",
                borderRadius: 999,
              }}
            >
              {timeWib} WIB
            </span>
          ) : null}
        </span>
      </div>

      <div className={styles.headerRightGroup}>
        <button
          type="button"
          className={styles.iconCircleBtn}
          style={{ position: "relative" }}
          aria-label="Notifikasi"
          onClick={(e) => {
            triggerSpringPress(e.currentTarget, 0.9);
            onNotifClick();
          }}
        >
          <BellIcon />
          {unreadCount > 0 && <span className={styles.notifDot} aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`${styles.iconCircleBtn} ${styles.iconCirclePrimary}`}
          aria-label="Tambah menu baru"
          onClick={(e) => {
            triggerSpringPress(e.currentTarget, 0.9);
            onAddClick();
          }}
        >
          <PlusIcon />
        </button>
      </div>
    </header>
  );
}
