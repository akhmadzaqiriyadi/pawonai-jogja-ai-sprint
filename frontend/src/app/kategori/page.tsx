"use client";

import { useRouter } from "next/navigation";
import { CategoryScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function KategoriPage() {
  const router = useRouter();
  const { categories, menus, addCategory, updateCategory, deleteCategory, requestConfirm } =
    usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <CategoryScreen
        categories={categories}
        menus={menus}
        onBack={() => router.back()}
        onAdd={addCategory}
        onUpdate={updateCategory}
        onDelete={(cat) =>
          requestConfirm(
            "Hapus Kategori?",
            `Kategori "${cat}" akan dihapus dari daftar pilihan.`,
            "Hapus",
            () => deleteCategory(cat)
          )
        }
      />
    </AppPageTemplate>
  );
}
