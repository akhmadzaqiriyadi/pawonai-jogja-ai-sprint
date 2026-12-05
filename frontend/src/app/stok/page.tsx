"use client";

import { useRouter } from "next/navigation";
import { StockScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { estimateRestockCost } from "@/types/pawonai";

export default function StokPage() {
  const router = useRouter();
  const {
    stocks,
    setStocks,
    masterIngredients,
    setShopping,
    suppliers,
    units,
    addUnit,
    showToast,
    requestConfirm,
  } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <StockScreen
        stocks={stocks}
        units={units}
        onAddUnit={addUnit}
        onBack={() =>
          typeof window !== "undefined" && window.history.length > 1
            ? router.back()
            : router.push("/")
        }
        onSaveStock={(saved) => {
          setStocks((prev) => {
            const exists = prev.some((s) => s.id === saved.id);
            return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
          });
          showToast(`Stok ${saved.name} tersimpan`);
        }}
        onDeleteStock={(id) =>
          requestConfirm("Hapus Stok Bahan?", "Stok bahan ini akan dihapus dari daftar.", "Hapus", () => {
            setStocks((prev) => prev.filter((s) => s.id !== id));
            showToast("Stok bahan dihapus");
          })
        }
        onAddToShopping={(item) => {
          const { buyQty, estimatedCost } = estimateRestockCost(item, masterIngredients);
          setShopping((prev) => {
            if (prev.some((p) => p.name.toLowerCase() === item.name.toLowerCase())) {
              return prev.map((p) =>
                p.name.toLowerCase() === item.name.toLowerCase() ? { ...p, checked: true } : p
              );
            }
            return [
              {
                id: "shop-st-" + item.id + "-" + Date.now(),
                name: item.name,
                qty: `${buyQty} ${item.unit}`,
                estimatedCost,
                supplier: suppliers[0]?.name || "Pasar Umum",
                checked: true,
              },
              ...prev,
            ];
          });
          showToast(`${item.name} ditambahkan ke Daftar Belanja`);
        }}
      />
    </AppPageTemplate>
  );
}
