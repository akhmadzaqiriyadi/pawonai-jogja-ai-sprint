"use client";

import { useState } from "react";
import { BellIcon, EditIcon, FormField, LiquidButton, LiquidSelect, SearchInput, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { NotificationItem, ReminderItem, WsConnectionStatus } from "@/types/pawonai";
import { SubScreenHeader } from "./SubScreenHeader";

interface NotificationScreenProps {
  notifications: NotificationItem[];
  wsStatus?: WsConnectionStatus;
  reminders?: ReminderItem[];
  onToggleReminder?: (id: string) => void;
  onTriggerReminder?: (id: string) => void;
  onDeleteReminder?: (id: string) => void;
  onAddReminder?: (title: string, time: string, repeat: ReminderItem["repeat"]) => void;
  onUpdateReminder?: (id: string, title: string, time: string, repeat: ReminderItem["repeat"]) => void;
  onBack: () => void;
  onMarkAllRead: () => void;
  onToggleRead: (id: string) => void;
  onDelete: (id: string) => void;
  onSelect: (notif: NotificationItem) => void;
}

export function NotificationScreen({
  notifications,
  wsStatus = "offline",
  reminders = [],
  onToggleReminder,
  onTriggerReminder,
  onDeleteReminder,
  onAddReminder,
  onUpdateReminder,
  onBack,
  onMarkAllRead,
  onToggleRead,
  onDelete,
  onSelect,
}: NotificationScreenProps) {
  const [search, setSearch] = useState("");
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("05:30");
  const [newRepeat, setNewRepeat] = useState<ReminderItem["repeat"]>("harian");
  const unreadCount = notifications.filter((n) => !n.read).length;
  const filtered = notifications.filter(
    (n) =>
      !search.trim() ||
      `${n.title} ${n.message}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader
        title="Notifikasi"
        onBack={onBack}
        rightSlot={
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              className={`${styles.badge} ${
                wsStatus === "connected" ? styles.badgeOk : styles.badgeWarn
              }`}
              style={{ fontSize: 10.5 }}
            >
              {wsStatus === "connected"
                ? "Terhubung"
                : wsStatus === "connecting" || wsStatus === "reconnecting"
                  ? "Menghubungkan..."
                  : "Terputus"}
            </span>
            {unreadCount > 0 ? (
              <LiquidButton
                variant="glass"
                style={{ minHeight: 34, padding: "6px 10px", fontSize: 11.5 }}
                onClick={onMarkAllRead}
              >
                Baca Semua
              </LiquidButton>
            ) : null}
          </div>
        }
      />

      <SearchInput
        placeholder="Cari notifikasi..."
        value={search}
        onChange={setSearch}
      />

      {onAddReminder && (
        <div className={styles.card} style={{ gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 750, color: "#08182e" }}>
              <BellIcon />
              <span>Pengingat Otomatis AI</span>
            </span>
            <span className={`${styles.badge} ${styles.badgeOk}`}>Proaktif</span>
          </div>

          {reminders.map((r) => (
            <div key={r.id} className={styles.rowLine} style={{ gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 650, color: r.active ? "#08182e" : "#94a3b8" }}>
                  {r.title}
                </div>
                <div style={{ fontSize: 11, color: "#52647c" }}>
                  Pukul {r.time} · {r.repeat}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                {onTriggerReminder && (
                  <button
                    type="button"
                    onClick={() => onTriggerReminder(r.id)}
                    className={styles.badge}
                    style={{
                      cursor: "pointer",
                      border: "1px solid rgba(14, 165, 233, 0.35)",
                      background: "rgba(14, 165, 233, 0.12)",
                      color: "#0369a1",
                      fontSize: 10.5,
                      fontWeight: 700,
                    }}
                  >
                    Tes
                  </button>
                )}
                {onToggleReminder && (
                  <button
                    type="button"
                    onClick={() => onToggleReminder(r.id)}
                    className={`${styles.badge} ${r.active ? styles.badgeOk : styles.badgeWarn}`}
                    style={{ border: "none", cursor: "pointer", fontSize: 10.5 }}
                  >
                    {r.active ? "ON" : "OFF"}
                  </button>
                )}
                {onUpdateReminder && (
                  <button
                    type="button"
                    className={styles.smallIconBtn}
                    aria-label={`Edit pengingat ${r.title}`}
                    onClick={() => {
                      setEditingReminderId(r.id);
                      setNewTitle(r.title);
                      setNewTime(r.time);
                      setNewRepeat(r.repeat);
                    }}
                  >
                    <EditIcon />
                  </button>
                )}
                {onDeleteReminder && (
                  <button
                    type="button"
                    className={styles.smallIconBtn}
                    style={{ color: "#b91c1c" }}
                    aria-label={`Hapus pengingat ${r.title}`}
                    onClick={() => {
                      if (editingReminderId === r.id) {
                        setEditingReminderId(null);
                        setNewTitle("");
                      }
                      onDeleteReminder(r.id);
                    }}
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
            </div>
          ))}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              if (editingReminderId && onUpdateReminder) {
                onUpdateReminder(editingReminderId, newTitle.trim(), newTime || "05:30", newRepeat);
                setEditingReminderId(null);
                setNewTitle("");
                return;
              }
              onAddReminder(newTitle.trim(), newTime || "05:30", newRepeat);
              setNewTitle("");
            }}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              paddingTop: 10,
              borderTop: "1px dashed rgba(8, 61, 98, 0.1)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: editingReminderId ? "#0369a1" : "#52647c" }}>
                {editingReminderId ? "EDIT PENGINGAT" : "Tambah Pengingat Baru"}
              </span>
              {editingReminderId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingReminderId(null);
                    setNewTitle("");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#52647c",
                    fontSize: 12,
                    fontWeight: 650,
                    cursor: "pointer",
                  }}
                >
                  Batal
                </button>
              )}
            </div>
            <FormField label={editingReminderId ? "Judul Pengingat" : "Isi Pengingat"}>
              <input
                className={styles.inputField}
                placeholder="Misal: Cek stok cabai & telur"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </FormField>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <FormField label="Jam">
                  <LiquidSelect
                    value={newTime}
                    onChange={setNewTime}
                    options={[
                      { value: "05:00", label: "05:00 WIB" },
                      { value: "05:30", label: "05:30 WIB" },
                      { value: "06:00", label: "06:00 WIB" },
                      { value: "08:00", label: "08:00 WIB" },
                      { value: "12:00", label: "12:00 WIB" },
                      { value: "17:00", label: "17:00 WIB" },
                      { value: "18:00", label: "18:00 WIB" },
                      { value: "20:00", label: "20:00 WIB" },
                      { value: "20:30", label: "20:30 WIB" },
                      { value: "21:00", label: "21:00 WIB" },
                    ]}
                    ariaLabel="Jam pengingat"
                  />
                </FormField>
              </div>
              <div style={{ minWidth: 0 }}>
                <FormField label="Frekuensi">
                  <LiquidSelect
                    value={newRepeat}
                    onChange={(val) => setNewRepeat(val as ReminderItem["repeat"])}
                    options={[
                      { value: "harian", label: "Harian" },
                      { value: "mingguan", label: "Mingguan" },
                      { value: "sekali", label: "Sekali" },
                    ]}
                    ariaLabel="Frekuensi pengingat"
                  />
                </FormField>
              </div>
            </div>
            <LiquidButton type="submit" variant="primary" disabled={!newTitle.trim()}>
              {editingReminderId ? "Simpan Perubahan Pengingat" : "+ Aktifkan Pengingat"}
            </LiquidButton>
          </form>
        </div>
      )}

      <div className={styles.card}>
        {filtered.length === 0 ? (
          <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 14 }}>
            Tidak ada notifikasi yang cocok.
          </div>
        ) : (
          filtered.map((n) => (
            <div
              key={n.id}
              className={styles.checkRowBtn}
              style={{
                background: n.read ? "#f7f9fc" : "#eef5ff",
                borderColor: n.read ? "rgba(8, 61, 98, 0.06)" : "rgba(8, 61, 98, 0.16)",
                cursor: "default",
              }}
            >
              <button
                type="button"
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  textAlign: "left",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
                onClick={() => onSelect(n)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {!n.read && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        background: "#2563eb",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: "#08182e" }}>
                    {n.title}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#52647c", lineHeight: 1.4 }}>{n.message}</div>
                <div style={{ fontSize: 11, color: "#64748b" }}>{n.time}</div>
              </button>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  style={{ fontSize: 10.5, width: "auto", padding: "0 8px" }}
                  onClick={() => onToggleRead(n.id)}
                >
                  {n.read ? "Unmark" : "Baca"}
                </button>
                <button
                  type="button"
                  className={styles.smallIconBtn}
                  style={{ color: "#b91c1c", alignSelf: "flex-end" }}
                  aria-label={`Hapus ${n.title}`}
                  onClick={() => onDelete(n.id)}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
