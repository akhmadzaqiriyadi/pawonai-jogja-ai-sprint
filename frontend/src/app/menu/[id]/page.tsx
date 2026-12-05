"use client";

import { useParams, useRouter } from "next/navigation";
import { MenuDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { useProductDetail } from "@/hooks";

export default function MenuDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { isLoggedIn, showToast, requestConfirm, menus, setMenus, profile } =
    usePawonai();
  const fallbackMenu = menus.find((m) => m.id === id);
  const { menu, isLoading } = useProductDetail(id, isLoggedIn, fallbackMenu);

  return (
    <DetailPageTemplate
      title="Detail Menu"
      notFoundMessage="Menu tidak ditemukan."
      isLoading={isLoading}
      fallbackHref="/dapur"
      renderContent={(_, handleBack) => {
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
