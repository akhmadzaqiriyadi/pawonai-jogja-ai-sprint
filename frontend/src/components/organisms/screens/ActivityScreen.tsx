"use client";

import { useMemo, useState } from "react";
import { ActivityBadges, SearchInput } from "@/components/atoms";
import { useInfiniteList } from "@/lib/useInfiniteList";
import styles from "@/styles/pawonai.module.css";
import {
  ACTIVITY_LOG_TYPES,
  ACTIVITY_TYPE_META,
  type ActivityLogItem,
  type ActivityLogType,
} from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface ActivityScreenProps {
  logs: ActivityLogItem[];
  onBack: () => void;
  onSelect: (log: ActivityLogItem) => void;
}

type ActivityFilter = "all" | ActivityLogType;

export function ActivityScreen({ logs, onBack, onSelect }: ActivityScreenProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ActivityFilter>("all");

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: logs.length };
    for (const t of ACTIVITY_LOG_TYPES) map[t] = 0;
    for (const l of logs) {
      map[l.type] = (map[l.type] ?? 0) + 1;
    }
    return map;
  }, [logs]);

  const filtered = logs.filter((log) => {
    if (typeFilter !== "all" && log.type !== typeFilter) return false;
    if (
      search.trim() &&
      !`${log.title} ${log.detail} ${log.type}`.toLowerCase().includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const { visibleItems, hasMore, sentinelRef } = useInfiniteList(filtered, 6);

  const filterChips: { id: ActivityFilter; label: string; color?: string; bg?: string; border?: string }[] = [
    { id: "all", label: "Semua" },
    ...ACTIVITY_LOG_TYPES.map((t) => ({ id: t as ActivityFilter, ...ACTIVITY_TYPE_META[t] })),
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader title="Semua Aktivitas" onBack={onBack} />

      <SearchInput
        placeholder="Cari aktivitas harga, stok, atau belanja..."
        value={search}
        onChange={setSearch}
      />

      <div
        role="tablist"
        aria-label="Filter jenis aktivitas"
        style={{
          display: "flex",
          gap: 6,
          overflowX: "auto",
          paddingBottom: 2,
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {filterChips.map((chip) => {
          const active = typeFilter === chip.id;
          const chipColor = chip.color ?? "#083d62";
          const chipBg = chip.bg ?? "rgba(8, 61, 98, 0.12)";
          const chipBorder = chip.border ?? "rgba(8, 61, 98, 0.28)";
          return (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTypeFilter(chip.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                flexShrink: 0,
                padding: "7px 12px",
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: active ? 700 : 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                color: active ? chipColor : "#475569",
                background: active ? chipBg : "rgba(255, 255, 255, 0.72)",
                border: active
                  ? `1.5px solid ${chipBorder}`
                  : "1px solid rgba(15, 23, 42, 0.1)",
                boxShadow: active ? "0 2px 8px rgba(15, 23, 42, 0.06)" : "none",
                backdropFilter: "blur(12px)",
                transition: "all 0.18s ease",
              }}
            >
              {chip.id !== "all" && (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: chipColor,
                    flexShrink: 0,
                  }}
                />
              )}
              <span>{chip.label}</span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  opacity: active ? 0.9 : 0.65,
                }}
              >
                {counts[chip.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.card}>
        {visibleItems.length === 0 ? (
          <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 12 }}>
            Tidak ada aktivitas yang cocok.
          </div>
        ) : (
          visibleItems.map((log) => (
            <button
              key={log.id}
              type="button"
              className={styles.rowLine}
              style={{
                width: "100%",
                background: "transparent",
                borderLeft: "none",
                borderRight: "none",
                borderTop: "none",
                textAlign: "left",
                cursor: "pointer",
                alignItems: "flex-start",
                gap: 10,
              }}
              onClick={() => onSelect(log)}
            >
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                <ActivityBadges type={log.type} title={log.title} />
                <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{log.title}</div>
                <div style={{ fontSize: 11.5, color: "#52647c" }}>{log.detail}</div>
              </div>
              <span style={{ fontSize: 11, color: "#52647c", whiteSpace: "nowrap", paddingTop: 2 }}>
                {log.time}
              </span>
            </button>
          ))
        )}
        {hasMore && (
          <div ref={sentinelRef} className={styles.infiniteSentinel}>
            Memuat aktivitas lainnya...
          </div>
        )}
      </div>
    </div>
  );
}
