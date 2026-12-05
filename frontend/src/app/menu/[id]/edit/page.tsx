"use client";

import { useParams, useRouter } from "next/navigation";
import { MenuFormScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { useProductDetail } from "@/hooks";

export default function EditMenuPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const {
    isLoggedIn,
    menus,
    setMenus,
    categories,
    addCategory,
    units,
    addUnit,
    masterIngredients,
    showToast,
    requestConfirm,
  } = usePawonai();
  const fallbackMenu = menus.find((m) => m.id === id);
  const { menu, isLoading } = useProductDetail(id, isLoggedIn, fallbackMenu);

  return (
    <DetailPageTemplate
      title="Edit Menu"
      notFoundMessage="Menu tidak ditemukan."
      isLoading={isLoading}
      fallbackHref="/dapur"
      renderContent={(_, handleBack) => {
        if (!menu) return null;
        return (
          <MenuFormScreen
            initialMenu={menu}
            categories={categories}
            units={units}
            masterIngredients={masterIngredients}
            onAddCategory={addCategory}
            onAddUnit={addUnit}
            onBack={handleBack}
            onSave={(savedMenu) => {
              setMenus((prev) => prev.map((m) => (m.id === savedMenu.id ? savedMenu : m)));
              showToast(`Menu "${savedMenu.name}" tersimpan`);
              router.push("/dapur");
            }}
            onDelete={(menuId) =>
              requestConfirm(
                "Hapus Menu?",
                "Menu beserta komposisi resepnya akan dihapus dari daftar.",
                "Hapus",
                () => {
                  setMenus((prev) => prev.filter((m) => m.id !== menuId));
                  showToast("Menu dihapus");
                  router.push("/dapur");
                }
              )
            }
          />
        );
      }}
    />
  );
}
