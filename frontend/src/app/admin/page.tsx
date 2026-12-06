"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellIcon, LiquidButton, RotateCcwIcon, ShieldCheckIcon, ZapIcon } from "@/components/atoms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { useReminders } from "@/hooks";
import { apiFetch } from "@/lib/api";
import styles from "@/styles/pawonai.module.css";

const ADMIN_UNLOCK_KEY = "pawon_admin_unlocked";
const ADMIN_PIN_KEY = "pawon_admin_pin_v1";
const CHAT_STORAGE_KEY = "pawon_ai_chat_v1";

interface UniversalPreset {
  label: string;
  startHhmmss: string;
  targetHhmm: string;
}

const UNIVERSAL_PRESETS: UniversalPreset[] = [
  { label: "05:30 Pagi (05:29:58)", startHhmmss: "05:29:58", targetHhmm: "05:30" },
  { label: "12:30 Siang (12:29:58)", startHhmmss: "12:29:58", targetHhmm: "12:30" },
  { label: "18:00 Sore (17:59:58)", startHhmmss: "17:59:58", targetHhmm: "18:00" },
  { label: "20:30 Malam (20:29:58)", startHhmmss: "20:29:58", targetHhmm: "20:30" },
];

function twoSecondsBeforeHhmm(hhmm: string): string | null {
  const secs = parseHhmmssToSeconds(`${hhmm}:00`);
  if (secs === null) return null;
  return formatSecondsToHhmmss(secs - 2);
}

function parseHhmmssToSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  const parts = trimmed.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const s = parts.length === 3 ? Number(parts[2]) : 0;
  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    !Number.isInteger(s) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59 ||
    s < 0 ||
    s > 59
  ) {
    return null;
  }
  return h * 3600 + m * 60 + s;
}

function formatSecondsToHhmmss(totalSec: number): string {
  const norm = ((totalSec % 86400) + 86400) % 86400;
  const h = Math.floor(norm / 3600);
  const m = Math.floor((norm % 3600) / 60);
  const s = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatSecondsToHhmm(totalSec: number): string {
  const norm = ((totalSec % 86400) + 86400) % 86400;
  const h = Math.floor(norm / 3600);
  const m = Math.floor((norm % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function AdminDemoPortalPage() {
  const {
    isLoggedIn,
    profile,
    demoClock,
    updateDemoClock,
    isUpdatingDemoClock,
    wsStatus,
    notifications,
    showToast,
    requestConfirm,
  } = usePawonai();
  const queryClient = useQueryClient();
  const { reminders, triggerReminderNow } = useReminders(isLoggedIn);

  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(ADMIN_UNLOCK_KEY) === "1";
  });
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [customInput, setCustomInput] = useState("04:59:58");
  const [tickingSec, setTickingSec] = useState<number | null>(null);
  const lastSyncedHhmmRef = useRef<string | null>(null);

  const handleUnlockAdmin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const clean = pinInput.trim();
      if (!clean) {
        setPinError("Masukkan PIN Admin");
        return;
      }
      setVerifyingPin(true);
      setPinError(null);
      try {
        await apiFetch<{ verified: boolean }>("/admin/verify-pin", {
          method: "POST",
          body: JSON.stringify({ pin: clean }),
        });
        if (typeof window !== "undefined") {
          sessionStorage.setItem(ADMIN_UNLOCK_KEY, "1");
          sessionStorage.setItem(ADMIN_PIN_KEY, clean);
        }
        setAdminUnlocked(true);
        setPinInput("");
        showToast("Akses Portal Admin dibuka");
      } catch (err) {
        setPinError(err instanceof Error ? err.message : "PIN Admin tidak valid");
      } finally {
        setVerifyingPin(false);
      }
    },
    [pinInput, showToast]
  );

  const handleLockAdmin = useCallback(() => {
    if (typeof window !== "undefined") {
      sessionStorage.removeItem(ADMIN_UNLOCK_KEY);
      sessionStorage.removeItem(ADMIN_PIN_KEY);
    }
    setAdminUnlocked(false);
    showToast("Portal Admin dikunci");
  }, [showToast]);

  const handleResetDemo = useCallback(() => {
    const savedPin = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_PIN_KEY) || "" : "";
    if (!savedPin) {
      showToast("Sesi admin perlu dibuka ulang dengan PIN sebelum reset");
      handleLockAdmin();
      return;
    }
    requestConfirm(
      "Reset Data Demo?",
      "Transaksi, pesanan, kulakan, stok, pengingat, notifikasi, & riwayat chat AI akan dikembalikan ke kondisi awal Bakpia Jogja (Push subscription HP tetap aman).",
      "Ya, Reset Sekarang",
      () => {
        setResettingDemo(true);
        void apiFetch<{ success: boolean; message: string }>("/admin/reset-demo", {
          method: "POST",
          body: JSON.stringify({ pin: savedPin }),
        })
          .then(async () => {
            setTickingSec(null);
            lastSyncedHhmmRef.current = null;
            if (typeof window !== "undefined") {
              window.localStorage.removeItem(CHAT_STORAGE_KEY);
              window.dispatchEvent(new Event("pawon-chat-reset"));
            }
            await queryClient.invalidateQueries();
            showToast("Data demo & riwayat chat berhasil direset ke kondisi awal");
          })
          .catch((err) => {
            showToast(err instanceof Error ? err.message : "Gagal mereset data demo");
          })
          .finally(() => {
            setResettingDemo(false);
          });
      }
    );
  }, [handleLockAdmin, queryClient, requestConfirm, showToast]);

  // Advance simulated universal clock every 1 second and sync backend whenever minute rolls over (:00)
  useEffect(() => {
    if (tickingSec === null) return;
    const timer = setInterval(() => {
      setTickingSec((prev) => {
        if (prev === null) return null;
        const next = (prev + 1) % 86400;
        const nextHhmm = formatSecondsToHhmm(next);
        if (next % 60 === 0 && lastSyncedHhmmRef.current !== nextHhmm) {
          lastSyncedHhmmRef.current = nextHhmm;
          void updateDemoClock(nextHhmm).then(() => {
            showToast(`Jam masuk ${nextHhmm} WIB — pengingat otomatis dievaluasi`);
          });
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [tickingSec, updateDemoClock, showToast]);

  const startUniversalClock = useCallback(
    async (rawTime: string, labelNote?: string) => {
      const secs = parseHhmmssToSeconds(rawTime);
      if (secs === null) {
        showToast("Format jam harus HH:MM:SS atau HH:MM (contoh 04:59:58)");
        return;
      }
      const hhmm = formatSecondsToHhmm(secs);
      const hhmmss = formatSecondsToHhmmss(secs);
      lastSyncedHhmmRef.current = hhmm;
      setTickingSec(secs);
      setCustomInput(hhmmss);
      await updateDemoClock(hhmm);
      showToast(
        labelNote ??
          `Jam universal dimulai dari ${hhmmss} WIB (otomatis sync saat pergantian menit)`
      );
    },
    [showToast, updateDemoClock]
  );

  const resetToLiveWib = useCallback(async () => {
    setTickingSec(null);
    lastSyncedHhmmRef.current = null;
    await updateDemoClock(null);
    showToast("Jam demo dikembalikan ke waktu Live WIB");
  }, [showToast, updateDemoClock]);

  const displayedClock =
    tickingSec !== null
      ? formatSecondsToHhmmss(tickingSec)
      : demoClock?.effectiveTimeWib
        ? `${demoClock.effectiveTimeWib}:00`
        : "--:--:--";

  return (
    <AppPageTemplate>
      <div data-gsap-item className={styles.sectionHeader}>
        <span className={styles.sectionTitle}>Portal Admin · Demo Simulator</span>
        {adminUnlocked && (
          <LiquidButton
            variant="glass"
            style={{ minHeight: 30, padding: "4px 10px", fontSize: 11.5 }}
            onClick={handleLockAdmin}
          >
            Kunci
          </LiquidButton>
        )}
      </div>

      {!adminUnlocked ? (
        <form
          data-gsap-item
          className={styles.card}
          onSubmit={handleUnlockAdmin}
          style={{ gap: 12 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheckIcon size={18} />
            <div style={{ fontSize: 14, fontWeight: 750, color: "#08182e" }}>
              Verifikasi PIN Admin
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: "#52647c", lineHeight: 1.45 }}>
            Masukkan PIN khusus Admin untuk mengakses simulator jam universal dan kontrol
            pengingat demo.
          </div>
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Masukkan PIN Admin..."
            aria-label="PIN Admin"
            autoFocus
            style={{
              height: 44,
              borderRadius: 12,
              border: "1px solid rgba(8, 61, 98, 0.18)",
              padding: "0 14px",
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: "0.2em",
              background: "rgba(255, 255, 255, 0.85)",
              color: "#08182e",
            }}
          />
          {pinError && (
            <div style={{ fontSize: 12, fontWeight: 650, color: "#b91c1c" }}>
              {pinError}
            </div>
          )}
          <LiquidButton type="submit" variant="primary" disabled={verifyingPin}>
            <ShieldCheckIcon size={14} />
            <span>{verifyingPin ? "Memverifikasi..." : "Buka Portal Admin"}</span>
          </LiquidButton>
        </form>
      ) : (
        <>

      <div data-gsap-item className={styles.card}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            SIMULASI JAM UNIVERSAL (HH:MM:SS)
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              className={`${styles.badge} ${
                wsStatus === "connected" ? styles.badgeOk : styles.badgeWarn
              }`}
            >
              {wsStatus === "connected"
                ? "WS Terhubung"
                : wsStatus === "connecting" || wsStatus === "reconnecting"
                  ? "WS Menyambung..."
                  : "WS Offline"}
            </span>
            <span
              className={`${styles.badge} ${
                demoClock?.isSimulated || tickingSec !== null
                  ? styles.badgeWarn
                  : styles.badgeOk
              }`}
            >
              {demoClock?.isSimulated || tickingSec !== null
                ? `Simulasi ${demoClock?.effectiveTimeWib ?? formatSecondsToHhmm(tickingSec ?? 0)}`
                : `Live ${demoClock?.effectiveTimeWib ?? "WIB"}`}
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 12,
            padding: "10px 14px",
            borderRadius: 14,
            background: "rgba(8, 61, 98, 0.06)",
          }}
        >
          <div
            style={{
              fontSize: 30,
              fontWeight: 800,
              letterSpacing: "0.04em",
              fontVariantNumeric: "tabular-nums",
              color: "#083d62",
            }}
          >
            {displayedClock}
          </div>
          <div style={{ fontSize: 12, fontWeight: 650, color: "#52647c", textAlign: "right" }}>
            {demoClock ? `${demoClock.greeting} (${demoClock.period})` : "Menunggu sesi"}
          </div>
        </div>

        <div style={{ fontSize: 12, color: "#52647c", lineHeight: 1.45 }}>
          Preset demo mulai 2 detik sebelum jam target (misal <b>04:59:58 → 05:00:00</b>)
          agar transisi pengingat & notifikasi real-time langsung terlihat saat presentasi.
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {UNIVERSAL_PRESETS.map((preset) => (
            <LiquidButton
              key={preset.label}
              variant={
                demoClock?.demoTimeOverride === preset.targetHhmm ? "primary" : "glass"
              }
              disabled={isUpdatingDemoClock}
              style={{ minHeight: 36, padding: "6px 12px", fontSize: 12 }}
              onClick={() => {
                void startUniversalClock(
                  preset.startHhmmss,
                  `Mulai ${preset.startHhmmss} → masuk ${preset.targetHhmm} WIB dalam 2 detik`
                );
              }}
            >
              {preset.label}
            </LiquidButton>
          ))}
          <LiquidButton
            variant={!demoClock?.isSimulated && tickingSec === null ? "primary" : "glass"}
            disabled={isUpdatingDemoClock}
            style={{ minHeight: 36, padding: "6px 12px", fontSize: 12 }}
            onClick={() => {
              void resetToLiveWib();
            }}
          >
            Live WIB
          </LiquidButton>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void startUniversalClock(customInput);
          }}
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}
        >
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="04:59:58"
            aria-label="Set jam universal HH:MM:SS"
            style={{
              flex: 1,
              minWidth: 0,
              height: 40,
              borderRadius: 12,
              border: "1px solid rgba(8, 61, 98, 0.16)",
              padding: "0 12px",
              fontSize: 14,
              fontWeight: 650,
              fontVariantNumeric: "tabular-nums",
              background: "rgba(255, 255, 255, 0.8)",
              color: "#08182e",
            }}
          />
          <LiquidButton
            type="submit"
            variant="primary"
            disabled={isUpdatingDemoClock}
            style={{ minHeight: 40, padding: "0 14px", fontSize: 12.5, whiteSpace: "nowrap" }}
          >
            <ZapIcon size={13} />
            <span>Set Jam Universal</span>
          </LiquidButton>
        </form>
      </div>

      <div data-gsap-item className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            JADWAL PENGINGAT AKTIF ({reminders.length})
          </div>
          <span style={{ fontSize: 11.5, color: "#52647c" }}>{profile.name}</span>
        </div>
        {reminders.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "#52647c" }}>
            Belum ada jadwal pengingat aktif.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {reminders.map((r) => (
              <div key={r.id} className={styles.rowLine}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>
                    {r.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#52647c" }}>
                    {r.time} WIB · {r.repeat}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  <LiquidButton
                    variant="glass"
                    style={{ minHeight: 32, padding: "4px 10px", fontSize: 11.5 }}
                    onClick={() => {
                      const start = twoSecondsBeforeHhmm(r.time);
                      if (start) {
                        void startUniversalClock(
                          start,
                          `Mulai ${start} → masuk ${r.time} WIB dalam 2 detik`
                        );
                      }
                    }}
                  >
                    <ZapIcon size={12} />
                    <span>2 dtk sblm</span>
                  </LiquidButton>
                  <LiquidButton
                    variant="glass"
                    style={{ minHeight: 32, padding: "4px 10px", fontSize: 11.5 }}
                    onClick={() => {
                      void triggerReminderNow(r.id).then(() => {
                        if (wsStatus !== "connected") {
                          showToast(`Pengingat "${r.title}" dikirim`);
                        }
                      });
                    }}
                  >
                    <BellIcon />
                    <span>Tes</span>
                  </LiquidButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {notifications.length > 0 && (
        <div data-gsap-item className={styles.card}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            NOTIFIKASI REAL-TIME TERBARU ({notifications.length})
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#08182e" }}>
            {notifications[0].title}
          </div>
          <div style={{ fontSize: 12.5, color: "#52647c", lineHeight: 1.45 }}>
            {notifications[0].message}
          </div>
        </div>
      )}

      <div data-gsap-item className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#b91c1c" }}>
          RESET DATA DEMO &amp; RIWAYAT CHAT
        </div>
        <div style={{ fontSize: 12.5, color: "#52647c", lineHeight: 1.45 }}>
          Mengembalikan stok, transaksi, order, notifikasi, 3 pengingat default, jam Live WIB, &amp;
          riwayat chat AI ke kondisi awal latihan (langganan Web Push HP tetap tersimpan).
        </div>
        <LiquidButton
          variant="glass"
          style={{ color: "#b91c1c", borderColor: "rgba(185, 28, 28, 0.3)" }}
          onClick={handleResetDemo}
          disabled={resettingDemo}
        >
          <RotateCcwIcon size={14} />
          <span>{resettingDemo ? "Mereset Database..." : "Reset Data Demo ke Kondisi Awal"}</span>
        </LiquidButton>
      </div>
        </>
      )}
    </AppPageTemplate>
  );
}
