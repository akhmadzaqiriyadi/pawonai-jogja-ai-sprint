"use client";

import { useRouter } from "next/navigation";
import { ReportScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { estimateRestockCost } from "@/types/pawonai";

export default function LaporanPage() {
  const router = useRouter();
  const {
    profile,
    menus,
    setMenus,
    stocks,
    masterIngredients,
    setShopping,
    suppliers,
    sales,
    avgMargin,
    aiInsights,
    handleExportCsv,
    showToast,
  } = usePawonai();
  return (
    <AppPageTemplate hideChrome>
      <ReportScreen
        profile={profile}
        menus={menus}
        stocks={stocks}
        masterIngredients={masterIngredients}
        sales={sales}
        avgMargin={avgMargin}
        aiInsights={aiInsights}
        onBack={() =>
          typeof window !== "undefined" && window.history.length > 1
            ? router.back()
            : router.push("/")
        }
        onExportCsv={handleExportCsv}
        onSelectMenu={(m) => router.push(`/menu/${m.id}`)}
        onAutoFixLowMargin={(menuId, suggestedPrice) => {
          setMenus((prev) =>
            prev.map((m) => (m.id === menuId ? { ...m, sellPrice: suggestedPrice } : m))
          );
          showToast(`Harga jual diperbarui ke Rp ${suggestedPrice.toLocaleString("id-ID")}`);
        }}
        onRestockLow={() => {
          const lowStocks = stocks.filter((s) => s.qtyNum <= s.minThreshold);
          setShopping((prev) => {
            const existing = new Set(prev.map((p) => p.name.toLowerCase()));
            const additions = lowStocks
              .filter((s) => !existing.has(s.name.toLowerCase()))
              .map((s) => {
                const { buyQty, estimatedCost } = estimateRestockCost(s, masterIngredients);
                return {
                  id: "shop-erp-" + s.id + "-" + Date.now(),
                  name: s.name,
                  qty: `${buyQty} ${s.unit}`,
                  estimatedCost,
                  supplier: suppliers[0]?.name || "Pasar Umum",
                  checked: true,
                };
              });
            return [...additions, ...prev];
          });
          showToast(`${lowStocks.length} bahan menipis masuk ke Daftar Belanja`);
        }}
      />
    </AppPageTemplate>
  );
}
