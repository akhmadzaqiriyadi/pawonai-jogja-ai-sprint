"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LiquidButton } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { StoreProfile } from "@/types/pawonai";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const subscribeStandalone = (cb: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
};

const getStandaloneSnapshot = () => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
};

interface AccountCardProps {
  profile: StoreProfile;
  onEditStore: () => void;
  onLogout: () => void;
}

export function AccountCard({
  profile,
  onEditStore,
  onLogout,
}: AccountCardProps) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const res = await installPrompt.userChoice;
      if (res.outcome === "accepted") setInstallPrompt(null);
      return;
    }
    setIosHint((prev) => !prev);
  };

  return (
    <div data-gsap-item className={styles.card}>
      <div className={styles.menuCardTop}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Image
            src="/icons/icon-192.png"
            alt="Avatar Warung"
            width={48}
            height={48}
            style={{ borderRadius: 14, objectFit: "cover" }}
          />
          <div>
            <div className={styles.menuName}>{profile.name}</div>
            <div className={styles.menuSub}>{profile.location} · SiBakul Terverifikasi</div>
          </div>
        </div>
        <span className={styles.badge}>Aktif</span>
      </div>

      <div className={styles.rowLine}>
        <span>Pemilik Usaha</span>
        <strong>{profile.owner}</strong>
      </div>
      <div className={styles.rowLine}>
        <span>Pasar Utama</span>
        <strong>{profile.market}</strong>
      </div>
      <div className={styles.rowLine}>
        <span>Target Margin Minimal</span>
        <strong>{profile.targetMargin}%</strong>
      </div>
      <div className={styles.rowLine}>
        <span>Mode Aplikasi</span>
        <strong>{isStandalone ? "Terinstall (PWA)" : "Browser Web"}</strong>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isStandalone ? "1fr" : "1fr 1fr", gap: 8 }}>
        <LiquidButton variant="glass" onClick={onEditStore}>
          Edit Profil Toko
        </LiquidButton>

        {!isStandalone && (
          <LiquidButton variant="primary" onClick={handleInstall}>
            Install Aplikasi
          </LiquidButton>
        )}
      </div>

      <button type="button" className={styles.dangerBtn} onClick={onLogout}>
        Keluar dari Akun
      </button>

      {iosHint && !isStandalone && (
        <div className={styles.aiStreamBubble} style={{ fontSize: 12.5, display: "grid", gap: 10 }}>
          <div>
            <strong>Cara Install di Android (Chrome):</strong>
            <div style={{ marginTop: 3, color: "#52647c", lineHeight: 1.45 }}>
              Tap menu <strong>⋮</strong> (titik tiga) di pojok kanan atas Chrome, lalu pilih{" "}
              <strong>Tambahkan ke Layar Utama</strong> atau <strong>Install aplikasi</strong>.
            </div>
          </div>
          <div style={{ borderTop: "1px solid rgba(15, 23, 42, 0.08)", paddingTop: 8 }}>
            <strong>Cara Install di iPhone (Safari):</strong>
            <div style={{ marginTop: 3, color: "#52647c", lineHeight: 1.45 }}>
              Tap tombol <strong>Share</strong> (ikon kotak + panah atas) di bawah Safari, lalu
              pilih <strong>Add to Home Screen</strong>.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
