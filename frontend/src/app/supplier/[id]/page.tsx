"use client";

import { useParams } from "next/navigation";
import { SupplierDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { useSupplierDetail } from "@/hooks";

export default function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isLoggedIn, showToast, requestConfirm, suppliers, setSuppliers } =
    usePawonai();
  const fallbackSupplier = suppliers.find((s) => s.id === id);
  const { supplier, isLoading } = useSupplierDetail(
    id,
    isLoggedIn,
    fallbackSupplier
  );

  return (
    <DetailPageTemplate
      title="Detail Supplier"
      notFoundMessage="Supplier tidak ditemukan."
      isLoading={isLoading}
      fallbackHref="/supplier"
      renderContent={(_, handleBack) => {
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
