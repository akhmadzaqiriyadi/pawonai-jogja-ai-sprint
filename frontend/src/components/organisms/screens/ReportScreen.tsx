"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangleIcon,
  CheckIcon,
  LiquidButton,
  SearchInput,
  SegmentedControl,
  ZapIcon,
} from "@/components/atoms";
import { SubScreenHeader } from "@/components/molecules";
import { filterSalesByPeriod, type ReportPeriodKey } from "@/lib/pawonHelpers";
import styles from "@/styles/pawonai.module.css";
import {
  calcMarginPercent,
  formatRp,
  type MasterIngredient,
  type MenuItem,
  type SaleRecord,
  type StockItem,
  type StoreProfile,
} from "@/types/pawonai";
import { MarginReportCard } from "../MarginReportCard";

type PeriodKey = ReportPeriodKey;

interface ReportScreenProps {
  profile: StoreProfile;
  menus: MenuItem[];
  stocks: StockItem[];
  masterIngredients: MasterIngredient[];
  sales?: SaleRecord[];
  avgMargin: number;
  onBack: () => void;
  onExportCsv: () => void;
  onSelectMenu: (menu: MenuItem) => void;
  onAutoFixLowMargin?: (menuId: string, suggestedPrice: number) => void;
  onRestockLow?: () => void;
}

const PERIOD_LABELS: Record<PeriodKey, string> = {
  "7d": "7 Hari Terakhir",
  "30d": "30 Hari Terakhir",
  "90d": "90 Hari Terakhir",
  all: "Semua Riwayat",
};

export function ReportScreen({
  profile,
  menus,
  stocks,
  masterIngredients,
  sales = [],
  avgMargin,
  onBack,
  onExportCsv,
  onSelectMenu,
  onAutoFixLowMargin,
  onRestockLow,
}: ReportScreenProps) {
  const [period, setPeriod] = useState<PeriodKey>("7d");
  const [search, setSearch] = useState("");

  const filteredSales = useMemo(
    () => filterSalesByPeriod(sales, period),
    [sales, period]
  );

  const totalOmzet = filteredSales.reduce((acc, s) => acc + s.totalRevenue, 0);
  const totalLaba = filteredSales.reduce((acc, s) => acc + s.totalProfit, 0);
  const totalHpp = filteredSales.reduce((acc, s) => acc + s.totalHpp, 0);

  const series = useMemo(() => {
    const label = PERIOD_LABELS[period];
    const points =
      filteredSales.length > 0
        ? [...filteredSales].reverse().map((s, idx) => {
            const parsedDate = Date.parse(s.createdAt);
            const dateLbl = Number.isFinite(parsedDate)
              ? new Date(parsedDate).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                })
              : `#${idx + 1}`;
            return {
              name: `${dateLbl} #${idx + 1}`,
              omzet: Math.round(s.totalRevenue / 1000),
              laba: Math.round(s.totalProfit / 1000),
            };
          })
        : [{ name: "Belum ada transaksi", omzet: 0, laba: 0 }];
    return {
      label,
      growth: `${filteredSales.length} transaksi tercatat`,
      points,
    };
  }, [period, filteredSales]);

  const lowMarginMenus = menus.filter(
    (m) => calcMarginPercent(m.hpp, m.sellPrice) < profile.targetMargin
  );
  const lowStocks = stocks.filter((s) => s.qtyNum <= s.minThreshold);
  const risingIngredients = masterIngredients.filter((ing) => ing.trend === "naik");

  const menuBarData = useMemo(
    () =>
      menus.map((m) => ({
        name: m.name.length > 12 ? m.name.slice(0, 12) + "…" : m.name,
        margin: calcMarginPercent(m.hpp, m.sellPrice),
        hpp: m.hpp,
        sellPrice: m.sellPrice,
      })),
    [menus]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; marginSum: number }>();
    menus.forEach((m) => {
      const prev = map.get(m.category) || { count: 0, marginSum: 0 };
      map.set(m.category, {
        count: prev.count + 1,
        marginSum: prev.marginSum + calcMarginPercent(m.hpp, m.sellPrice),
      });
    });
    return Array.from(map.entries()).map(([cat, val]) => ({
      category: cat,
      count: val.count,
      avgMargin: Math.round(val.marginSum / Math.max(1, val.count)),
    }));
  }, [menus]);

  const filteredMenus = menus.filter(
    (m) =>
      !search.trim() ||
      `${m.name} ${m.category}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const fluctuationSummary =
    risingIngredients.length > 0
      ? risingIngredients.map((i) => i.name).slice(0, 2).join(", ") + " naik"
      : "Semua harga stabil";

  const sortedByMargin = useMemo(
    () =>
      [...menus].sort(
        (a, b) => calcMarginPercent(b.hpp, b.sellPrice) - calcMarginPercent(a.hpp, a.sellPrice)
      ),
    [menus]
  );
  const starMenu = sortedByMargin[0];
  const criticalMenu = lowMarginMenus[0];
  const suggestedCriticalPrice = criticalMenu
    ? Math.ceil(criticalMenu.hpp / (1 - profile.targetMargin / 100) / 500) * 500
    : 0;
  const menuRatio =
    menus.length > 0 ? (menus.length - lowMarginMenus.length) / menus.length : 1;
  const stockRatio =
    stocks.length > 0 ? (stocks.length - lowStocks.length) / stocks.length : 1;
  const priceRatio =
    masterIngredients.length > 0
      ? (masterIngredients.length - risingIngredients.length) / masterIngredients.length
      : 1;
  const erpHealthScore = Math.round((menuRatio * 0.45 + stockRatio * 0.35 + priceRatio * 0.2) * 100);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SubScreenHeader
        title="Analitik & SiBakul DIY"
        onBack={onBack}
        rightSlot={
          <span className={styles.badge} style={{ fontSize: 10.5 }}>
            SiBakul OK
          </span>
        }
      />

      <SegmentedControl
        ariaLabel="Periode analitik"
        fullWidth
        value={period}
        onChange={setPeriod}
        options={[
          { id: "7d", label: "7 Hari" },
          { id: "30d", label: "30 Hari" },
          { id: "90d", label: "90 Hari" },
          { id: "all", label: "Semua" },
        ]}
      />

      {/* 4 KPI Analytics Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 10 }}>
        <div className={styles.card} style={{ gap: 4, padding: 12, minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#52647c" }}>OMZET ({series.label.toUpperCase()})</div>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: "#08182e", overflowWrap: "anywhere" }}>{formatRp(totalOmzet)}</div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#0d7a5f" }}>{series.growth}</div>
        </div>

        <div className={styles.card} style={{ gap: 4, padding: 12, minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#52647c" }}>ESTIMASI LABA BERSIH</div>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: "#083d62", overflowWrap: "anywhere" }}>{formatRp(totalLaba)}</div>
          <div style={{ fontSize: 11, fontWeight: 650, color: "#52647c" }}>Rata-rata margin {avgMargin}%</div>
        </div>

        <div className={styles.card} style={{ gap: 4, padding: 12, minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#52647c" }}>TOTAL MODAL (HPP)</div>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: "#08182e", overflowWrap: "anywhere" }}>{formatRp(totalHpp)}</div>
          <div style={{ fontSize: 11, fontWeight: 650, color: "#52647c" }}>
            {totalOmzet > 0 ? Math.round((totalHpp / totalOmzet) * 100) : 0}% dari omzet
          </div>
        </div>

        <div className={styles.card} style={{ gap: 4, padding: 12, minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#52647c" }}>KESEHATAN DAPUR</div>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: lowMarginMenus.length > 0 ? "#b45309" : "#0d7a5f" }}>
            {menus.length - lowMarginMenus.length}/{menus.length} Menu Aman
          </div>
          <div style={{ fontSize: 11, fontWeight: 650, color: lowStocks.length > 0 ? "#b45309" : "#0d7a5f" }}>
            {lowStocks.length > 0 ? `${lowStocks.length} stok menipis` : "Semua stok aman"}
          </div>
        </div>
      </div>

      {/* Ringkasan Cerdas AI */}
      <div
        className={styles.card}
        style={{
          borderColor: "rgba(8, 61, 98, 0.16)",
          background: "linear-gradient(145deg, rgba(255,255,255,0.94), rgba(240,247,255,0.9))",
          gap: 10,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13.5,
              fontWeight: 750,
              color: "#083d62",
            }}
          >
            <ZapIcon size={14} />
            <span>Ringkasan Cerdas AI</span>
          </span>
          <span
            className={`${styles.badge} ${erpHealthScore >= 75 ? styles.badgeOk : styles.badgeWarn}`}
          >
            Skor Usaha {erpHealthScore}/100
          </span>
        </div>

        <div className={styles.rowLine} style={{ alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.45, color: "#334155" }}>
            <strong style={{ color: "#08182e" }}>Paling Untung:</strong>{" "}
            {starMenu
              ? `${starMenu.name} (Margin ${calcMarginPercent(starMenu.hpp, starMenu.sellPrice)}%, untung ${formatRp(starMenu.sellPrice - starMenu.hpp)}/porsi).`
              : "Belum ada menu."}
          </div>
          <span className={`${styles.badge} ${styles.badgeOk}`} style={{ flexShrink: 0 }}>
            <CheckIcon size={11} />
          </span>
        </div>

        <div className={styles.rowLine} style={{ alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.45, color: "#334155" }}>
            <strong style={{ color: "#08182e" }}>Perlu Cek Harga:</strong>{" "}
            {criticalMenu
              ? `${criticalMenu.name} baru ${calcMarginPercent(criticalMenu.hpp, criticalMenu.sellPrice)}% (target ${profile.targetMargin}%). Naikkan ke ${formatRp(suggestedCriticalPrice)} bisa tambah untung ~${formatRp((suggestedCriticalPrice - criticalMenu.sellPrice) * 30 * 30)}/bulan.`
              : `Semua ${menus.length} menu sudah aman di atas target ${profile.targetMargin}%.`}
          </div>
          {criticalMenu && (
            <span className={`${styles.badge} ${styles.badgeWarn}`} style={{ flexShrink: 0 }}>
              <AlertTriangleIcon size={11} />
            </span>
          )}
        </div>

        <div className={styles.rowLine} style={{ alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.45, color: "#334155" }}>
            <strong style={{ color: "#08182e" }}>Belanja &amp; Stok:</strong>{" "}
            {risingIngredients.length > 0
              ? `${risingIngredients.length} bahan lagi naik (${risingIngredients.map((i) => i.name).slice(0, 2).join(", ")}) & ${lowStocks.length} stok hampir habis.`
              : `Harga bahan stabil & ${lowStocks.length} stok hampir habis.`}
          </div>
        </div>

        {(criticalMenu && onAutoFixLowMargin) || (lowStocks.length > 0 && onRestockLow) ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 4 }}>
            {criticalMenu && onAutoFixLowMargin && (
              <LiquidButton
                variant="primary"
                style={{ whiteSpace: "normal", textAlign: "center", lineHeight: 1.3 }}
                onClick={() => onAutoFixLowMargin(criticalMenu.id, suggestedCriticalPrice)}
              >
                Naikkan {criticalMenu.name} ke {formatRp(suggestedCriticalPrice)}
              </LiquidButton>
            )}
            {lowStocks.length > 0 && onRestockLow && (
              <LiquidButton
                variant="glass"
                style={{ whiteSpace: "normal", textAlign: "center", lineHeight: 1.3 }}
                onClick={onRestockLow}
              >
                Masukkan {lowStocks.length} Stok Menipis ke Belanja
              </LiquidButton>
            )}
          </div>
        ) : null}
      </div>

      {/* Recharts AreaChart: Omzet vs Laba */}
      <div className={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
            TREN OMZET VS LABA (RIBU RP)
          </span>
          <span style={{ fontSize: 11, fontWeight: 650, color: "#083d62" }}>{series.label}</span>
        </div>
        <div style={{ width: "100%", height: 190 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series.points} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="omzetGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#083d62" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#083d62" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="labaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0d7a5f" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#0d7a5f" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.08)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#52647c" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#52647c" }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid rgba(15,23,42,0.08)",
                  fontSize: 12,
                  background: "rgba(255,255,255,0.96)",
                }}
              />
              <Area
                type="monotone"
                dataKey="omzet"
                name="Omzet (rb)"
                stroke="#083d62"
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#omzetGrad)"
              />
              <Area
                type="monotone"
                dataKey="laba"
                name="Laba (rb)"
                stroke="#0d7a5f"
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#labaGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recharts BarChart: Margin per Menu */}
      {menuBarData.length > 0 && (
        <div className={styles.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
              MARGIN PER MENU (TARGET {profile.targetMargin}%)
            </span>
          </div>
          <div style={{ width: "100%", height: 170 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={menuBarData} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.08)" />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: "#52647c" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#52647c" }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid rgba(15,23,42,0.08)",
                    fontSize: 12,
                    background: "rgba(255,255,255,0.96)",
                  }}
                />
                <Bar dataKey="margin" name="Margin (%)" radius={[6, 6, 0, 0]}>
                  {menuBarData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.margin < profile.targetMargin ? "#d97706" : "#083d62"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Breakdown Kategori */}
      {categoryBreakdown.length > 0 && (
        <div className={styles.card}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>RINGKASAN PER KATEGORI</div>
          {categoryBreakdown.map((item) => (
            <div key={item.category} className={styles.rowLine}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{item.category}</div>
                <div style={{ fontSize: 11.5, color: "#52647c" }}>{item.count} menu aktif</div>
              </div>
              <span className={`${styles.badge} ${item.avgMargin < profile.targetMargin ? styles.badgeWarn : ""}`}>
                Avg +{item.avgMargin}%
              </span>
            </div>
          ))}
        </div>
      )}

      {/* SiBakul DIY Export Card */}
      <MarginReportCard
        monthlyProfit={totalLaba}
        fluctuationAlert={fluctuationSummary}
        onExportClick={onExportCsv}
      />

      {/* Detail Performa Menu + Search */}
      <SearchInput
        placeholder="Cari performa menu atau kategori..."
        value={search}
        onChange={setSearch}
      />

      <div className={styles.card}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#52647c" }}>
          PERFORMA MARGIN PER MENU ({filteredMenus.length})
        </div>
        {filteredMenus.map((m) => {
          const margin = calcMarginPercent(m.hpp, m.sellPrice);
          return (
            <button
              key={m.id}
              type="button"
              className={styles.rowLine}
              style={{
                width: "100%",
                background: "transparent",
                borderLeft: "none",
                borderRight: "none",
                borderTop: "none",
                textAlign: "left",
                cursor: "pointer",
              }}
              onClick={() => onSelectMenu(m)}
            >
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{m.name}</div>
                <div style={{ fontSize: 11.5, color: "#52647c" }}>
                  {m.category} · HPP {formatRp(m.hpp)} · Jual {formatRp(m.sellPrice)}
                </div>
              </div>
              <span className={`${styles.badge} ${margin < profile.targetMargin ? styles.badgeWarn : ""}`}>
                +{margin}%
              </span>
            </button>
          );
        })}
        {filteredMenus.length === 0 && (
          <div style={{ fontSize: 13, fontWeight: 600, color: "#52647c", textAlign: "center", padding: "8px 0" }}>
            Menu tidak ditemukan.
          </div>
        )}
      </div>
    </div>
  );
}
