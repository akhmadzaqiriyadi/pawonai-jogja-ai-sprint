"use client";

import { useRouter } from "next/navigation";
import { MenuFormScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function TambahMenuPage() {
  const router = useRouter();
  const {
    categories,
    addCategory,
    units,
    addUnit,
    masterIngredients,
    setMenus,
    setDapurView,
    showToast,
  } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <MenuFormScreen
        categories={categories}
        units={units}
        masterIngredients={masterIngredients}
        onAddCategory={addCategory}
        onAddUnit={addUnit}
        onBack={() => router.back()}
        onSave={(savedMenu) => {
          setMenus((prev) => [savedMenu, ...prev]);
          setDapurView("menu");
          showToast(`Menu "${savedMenu.name}" tersimpan`);
          router.push("/dapur");
        }}
      />
    </AppPageTemplate>
  );
}
