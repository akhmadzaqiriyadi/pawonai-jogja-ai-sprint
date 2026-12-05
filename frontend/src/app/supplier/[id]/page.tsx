"use client";

import { SupplierDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function SupplierDetailPage() {
  const { showToast, requestConfirm, suppliers, setSuppliers } = usePawonai();

  return (
    <DetailPageTemplate
      title="Detail Supplier"
      notFoundMessage="Supplier tidak ditemukan."
      fallbackHref="/supplier"
      renderContent={(id, handleBack) => {
        const supplier = suppliers.find((s) => s.id === id);
        if (!supplier) return null;
        return (
          <SupplierDetailScreen
            supplier={supplier}
            onBack={handleBack}
            onDelete={(supId) =>
              requestConfirm(
                "Hapus Supplier?",
                "Kontak supplier akan dihapus dari daftar.",
                "Hapus",
                () => {
                  setSuppliers((prev) => prev.filter((s) => s.id !== supId));
                  showToast("Supplier dihapus");
                  handleBack();
                }
              )
            }
          />
        );
      }}
    />
  );
}
