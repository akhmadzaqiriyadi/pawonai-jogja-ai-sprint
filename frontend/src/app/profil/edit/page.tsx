"use client";

import { useRouter } from "next/navigation";
import { StoreEditScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function ProfilEditPage() {
  const router = useRouter();
  const { profile, setProfile, showToast } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <StoreEditScreen
        profile={profile}
        onBack={() => router.back()}
        onSave={(updated) => {
          setProfile(updated);
          showToast("Profil toko diperbarui");
          router.back();
        }}
      />
    </AppPageTemplate>
  );
}
