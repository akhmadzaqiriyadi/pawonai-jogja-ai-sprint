"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BellIcon, LiquidButton } from "@/components/atoms";
import { ensureWebPushSubscribed } from "@/lib/webPush";
import styles from "@/styles/pawonai.module.css";

gsap.registerPlugin(useGSAP);

export async function showBrowserPopupNotification(
  title: string,
  body: string,
  tag?: string
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: tag || "pawonai-alert",
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url: "/notifikasi" },
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    try {
      new Notification(title, options);
    } catch {
      // ignore
    }
  }
}

async function requestPermissionSafe(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }
  return new Promise<NotificationPermission>((resolve) => {
    let settled = false;
    const finish = (perm: NotificationPermission) => {
      if (settled) return;
      settled = true;
      resolve(perm);
    };

    const timer = window.setTimeout(() => {
      finish(Notification.permission);
    }, 5000);

    try {
      const maybePromise = Notification.requestPermission((legacyPerm) => {
        window.clearTimeout(timer);
        finish(legacyPerm);
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise
          .then((perm) => {
            window.clearTimeout(timer);
            finish(perm);
          })
          .catch(() => {
            window.clearTimeout(timer);
            finish(Notification.permission);
          });
      }
    } catch {
      window.clearTimeout(timer);
      finish(Notification.permission);
    }
  });
}

interface NotificationPermissionGateProps {
  enabled: boolean;
}

const NOTIF_DISMISSED_KEY = "pawon_notif_gate_dismissed_v1";

export function NotificationPermissionGate({ enabled }: NotificationPermissionGateProps) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(NOTIF_DISMISSED_KEY) === "1";
  });
  const [requesting, setRequesting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const handleDismiss = useCallback(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(NOTIF_DISMISSED_KEY, "1");
    }
    setDismissed(true);
  }, []);

  const syncPermission = useCallback(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
    if (Notification.permission === "granted") {
      setHint(null);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(syncPermission, 0);
    return () => clearTimeout(timer);
  }, [syncPermission]);

  useEffect(() => {
    if (!enabled) return;
    const onFocusOrVisible = () => syncPermission();
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [enabled, syncPermission]);

  const blocked =
    enabled && !dismissed && permission !== "unsupported" && permission !== "granted";

  useGSAP(
    () => {
      if (!blocked || !boxRef.current) return;
      gsap.fromTo(
        boxRef.current,
        { scale: 0.92, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.28, ease: "power3.out" }
      );
    },
    { dependencies: [blocked] }
  );

  const handleRequestPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setRequesting(true);
    setHint(null);
    try {
      const result = await requestPermissionSafe();
      setPermission(result);
      if (result === "granted") {
        void ensureWebPushSubscribed();
        await showBrowserPopupNotification(
          "Notifikasi Pop-Up PawonAI Aktif",
          "Pengingat kulakan, stok menipis, & pesanan masuk siap muncul real-time.",
          "pawonai-permission-granted"
        );
      } else if (result === "default") {
        const isInsecure = typeof window !== "undefined" && !window.isSecureContext;
        setHint(
          isInsecure
            ? "Akses via IP non-HTTPS memblokir izin pop-up browser. Buka lewat localhost atau HTTPS untuk mengaktifkan."
            : "Prompt izin tidak muncul atau ditutup. Pastikan tidak memakai mode incognito/webview, lalu coba klik lagi."
        );
      }
    } finally {
      setRequesting(false);
    }
  };

  if (!blocked) return null;

  const isDenied = permission === "denied";

  return (
    <div
      className={styles.alertOverlay}
      role="alertdialog"
      aria-modal="true"
      aria-label="Wajib Aktifkan Notifikasi Pop-Up"
    >
      <div
        ref={boxRef}
        className={styles.alertBox}
        style={{
          maxWidth: "min(360px, calc(100vw - 32px))",
          padding: "22px 20px",
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 15,
            background: "rgba(14, 165, 233, 0.14)",
            color: "#0284c7",
            display: "grid",
            placeItems: "center",
          }}
        >
          <BellIcon />
        </div>

        <div
          style={{
            fontSize: 16.5,
            fontWeight: 750,
            color: "#08182e",
            lineHeight: 1.3,
            textWrap: "balance",
          }}
        >
          Wajib Aktifkan Notifikasi Pop-Up
        </div>

        <div style={{ fontSize: 13, color: "#52647c", lineHeight: 1.5 }}>
          {isDenied ? (
            <>
              Izin notifikasi di browser sedang <b>diblokir</b>. Klik ikon gembok/pengaturan di
              sebelah kiri URL browser, ubah <b>Notifikasi → Izinkan (Allow)</b>, lalu tekan tombol
              di bawah.
            </>
          ) : (
            <>
              PawonAI mewajibkan notifikasi pop-up aktif supaya jadwal belanja pasar, alert stok
              menipis, dan pesanan masuk langsung muncul real-time.
            </>
          )}
        </div>

        {hint && (
          <div
            style={{
              width: "100%",
              padding: "9px 11px",
              borderRadius: 12,
              background: "rgba(245, 158, 11, 0.14)",
              color: "#92400e",
              fontSize: 12,
              lineHeight: 1.45,
              textAlign: "left",
            }}
          >
            {hint}
          </div>
        )}

        <div style={{ width: "100%", marginTop: 2, display: "flex", flexDirection: "column", gap: 8 }}>
          {isDenied ? (
            <LiquidButton
              variant="primary"
              style={{ width: "100%" }}
              onClick={() => {
                syncPermission();
                if (typeof window !== "undefined" && "Notification" in window) {
                  if (Notification.permission === "granted") {
                    void ensureWebPushSubscribed();
                  } else {
                    setHint(
                      "Browser/APK masih membaca status diblokir. Jika sudah diubah di Pengaturan, muat ulang halaman atau pilih Nanti Saja."
                    );
                  }
                }
              }}
            >
              Saya Sudah Izinkan, Cek Ulang
            </LiquidButton>
          ) : (
            <LiquidButton
              variant="primary"
              style={{ width: "100%" }}
              onClick={handleRequestPermission}
              disabled={requesting}
            >
              {requesting ? "Meminta Izin..." : "Izinkan Notifikasi Pop-Up"}
            </LiquidButton>
          )}
          <LiquidButton
            variant="glass"
            style={{ width: "100%" }}
            onClick={handleDismiss}
          >
            Nanti Saja
          </LiquidButton>
        </div>
      </div>
    </div>
  );
}
