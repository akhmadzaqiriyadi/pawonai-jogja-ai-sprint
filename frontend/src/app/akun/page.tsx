"use client";

import { useRouter } from "next/navigation";
import { LiquidButton } from "@/components/atoms";
import { AccountCard, OwnerSecurityCard } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import styles from "@/styles/pawonai.module.css";

const DEMO_CLOCK_PRESETS: { label: string; value: string | null }[] = [
  { label: "Live WIB", value: null },
  { label: "05:30 Pagi", value: "05:30" },
  { label: "12:30 Siang", value: "12:30" },
  { label: "18:00 Sore", value: "18:00" },
  { label: "20:30 Malam", value: "20:30" },
];

export default function AkunPage() {
  const router = useRouter();
  const {
    profile,
    authUser,
    updateAuthProfile,
    setIsLoggedIn,
    demoClock,
    updateDemoClock,
    isUpdatingDemoClock,
    showToast,
    requestConfirm,
  } = usePawonai();

  return (
    <AppPageTemplate>
      <div data-gsap-item className={styles.sectionHeader}>
        <span className={styles.sectionTitle}>Profil Toko & Aplikasi</span>
      </div>
      <AccountCard
        profile={profile}
        onEditStore={() => router.push("/profil/edit")}
        onLogout={() =>
          requestConfirm(
            "Keluar dari Akun?",
            `Anda akan keluar dari sesi ${profile.name}.`,
            "Keluar",
            () => {
              setIsLoggedIn(false);
              showToast("Berhasil keluar dari akun");
            }
          )
        }
      />

      {demoClock && (
        <div data-gsap-item className={styles.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
              SIMULASI WAKTU DEMO (WIB)
            </div>
            <span className={`${styles.badge} ${demoClock.isSimulated ? styles.badgeWarn : styles.badgeOk}`}>
              {demoClock.isSimulated ? `Simulasi ${demoClock.effectiveTimeWib}` : `Live ${demoClock.effectiveTimeWib}`}
            </span>
          </div>
          <div className={styles.rowLine}>
            <span>Sapaan Aktif</span>
            <strong>{demoClock.greeting} ({demoClock.period})</strong>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {DEMO_CLOCK_PRESETS.map((preset) => {
              const isSelected =
                preset.value === null
                  ? !demoClock.isSimulated
                  : demoClock.demoTimeOverride === preset.value;
              return (
                <LiquidButton
                  key={preset.label}
                  variant={isSelected ? "primary" : "glass"}
                  disabled={isUpdatingDemoClock}
                  style={{ minHeight: 34, padding: "6px 12px", fontSize: 12 }}
                  onClick={() => {
                    void updateDemoClock(preset.value).then(() => {
                      showToast(
                        preset.value
                          ? `Jam demo diset ke ${preset.value} WIB`
                          : "Jam demo kembali ke waktu WIB asli"
                      );
                    });
                  }}
                >
                  {preset.label}
                </LiquidButton>
              );
            })}
          </div>
        </div>
      )}

      <OwnerSecurityCard
        defaultOwnerName={profile.owner}
        authUser={authUser}
        onUpdateAuthProfile={async (payload) => {
          await updateAuthProfile(payload);
          showToast("Akun pemilik berhasil diperbarui");
        }}
      />
    </AppPageTemplate>
  );
}
