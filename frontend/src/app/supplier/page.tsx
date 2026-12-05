"use client";

import { useRouter } from "next/navigation";
import { SupplierScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function SupplierPage() {
  const router = useRouter();
  const { suppliers, setSuppliers, profile, showToast, requestConfirm } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <SupplierScreen
        suppliers={suppliers}
        defaultMarket={profile.market}
        onBack={() => router.back()}
        onSaveSupplier={(sup) => {
          setSuppliers((prev) => {
            const exists = prev.some((s) => s.id === sup.id);
            return exists ? prev.map((s) => (s.id === sup.id ? sup : s)) : [sup, ...prev];
          });
          showToast(`Supplier ${sup.name} tersimpan`);
        }}
        onDeleteSupplier={(id) =>
          requestConfirm("Hapus Supplier?", "Kontak supplier akan dihapus dari daftar.", "Hapus", () => {
            setSuppliers((prev) => prev.filter((s) => s.id !== id));
            showToast("Supplier dihapus");
          })
        }
        onSelect={(sup) => router.push(`/supplier/${sup.id}`)}
      />
    </AppPageTemplate>
  );
}
