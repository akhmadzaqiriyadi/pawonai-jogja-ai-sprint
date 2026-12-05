"use client";

import { useRouter } from "next/navigation";
import { AccountCard, OwnerSecurityCard } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import styles from "@/styles/pawonai.module.css";

export default function AkunPage() {
  const router = useRouter();
  const {
    profile,
    authUser,
    updateAuthProfile,
    setIsLoggedIn,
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
