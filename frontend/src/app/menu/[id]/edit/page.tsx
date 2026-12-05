"use client";

import { useRouter } from "next/navigation";
import { MenuFormScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function EditMenuPage() {
  const router = useRouter();
  const {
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

  return (
    <DetailPageTemplate
      title="Edit Menu"
      notFoundMessage="Menu tidak ditemukan."
      fallbackHref="/dapur"
      renderContent={(id, handleBack) => {
        const menu = menus.find((m) => m.id === id);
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
