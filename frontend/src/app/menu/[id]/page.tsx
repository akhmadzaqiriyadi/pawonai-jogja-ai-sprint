"use client";

import { useRouter } from "next/navigation";
import { MenuDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function MenuDetailPage() {
  const router = useRouter();
  const { showToast, requestConfirm, menus, setMenus, profile } = usePawonai();

  return (
    <DetailPageTemplate
      title="Detail Menu"
      notFoundMessage="Menu tidak ditemukan."
      fallbackHref="/dapur"
      renderContent={(id, handleBack) => {
        const menu = menus.find((m) => m.id === id);
        if (!menu) return null;
        return (
          <MenuDetailScreen
            menu={menu}
            targetMargin={profile.targetMargin}
            onBack={handleBack}
            onEdit={(target) => router.push(`/menu/${target.id}/edit`)}
            onDelete={(menuId) =>
              requestConfirm(
                "Hapus Menu?",
                "Menu beserta komposisi resepnya akan dihapus dari daftar.",
                "Hapus",
                () => {
                  setMenus((prev) => prev.filter((m) => m.id !== menuId));
                  showToast("Menu dihapus");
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
