"use client";

import { useRouter } from "next/navigation";
import { HeroMarginCard, HomeOverview } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { calcMarginPercent } from "@/types/pawonai";

export default function HomePage() {
  const router = useRouter();
  const { profile, menus, stocks, logs, avgMargin, dailyRevenue, dailyNetProfit } = usePawonai();

  const lowMarginMenus = menus.filter(
    (m) => calcMarginPercent(m.hpp, m.sellPrice) < profile.targetMargin
  );
  const lowStocks = stocks.filter((s) => s.qtyNum <= s.minThreshold);

  return (
    <AppPageTemplate>
      <HeroMarginCard
        outletName={`${profile.name} · ${profile.location}`}
        avgMargin={avgMargin}
        dailyRevenue={dailyRevenue}
        activeMenuCount={menus.length}
        netProfit={dailyNetProfit}
      />
      <HomeOverview
        lowMarginMenus={lowMarginMenus}
        lowStocks={lowStocks}
        logs={logs}
        onOpenStockScreen={() => router.push("/stok")}
        onOpenSupplierScreen={() => router.push("/supplier")}
        onOpenKasirScreen={() => router.push("/kasir")}
        onOpenReportScreen={() => router.push("/laporan")}
        onOpenMenuDetail={(m) => router.push(`/menu/${m.id}`)}
        onOpenActivityDetail={(log) => router.push(`/aktivitas/${log.id}`)}
        onSeeAllActivities={() => router.push("/aktivitas")}
      />
    </AppPageTemplate>
  );
}
