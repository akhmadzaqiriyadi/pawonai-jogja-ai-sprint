"use client";

import { ActivityBadges, IosKasirIcon, IosLaporanIcon, IosStokIcon, IosSupplierIcon } from "@/components/atoms";
import { triggerSpringPress } from "@/lib/animations";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, formatRp, type ActivityLogItem, type MenuItem, type StockItem } from "@/types/pawonai";

interface HomeOverviewProps {
  lowMarginMenus: MenuItem[];
  lowStocks: StockItem[];
  logs: ActivityLogItem[];
  onOpenStockScreen: () => void;
  onOpenSupplierScreen: () => void;
  onOpenReportScreen: () => void;
  onOpenKasirScreen?: () => void;
  onOpenMenuDetail: (menu: MenuItem) => void;
  onOpenActivityDetail: (log: ActivityLogItem) => void;
  onSeeAllActivities: () => void;
}

export function HomeOverview({
  lowMarginMenus,
  lowStocks,
  logs,
  onOpenStockScreen,
  onOpenSupplierScreen,
  onOpenReportScreen,
  onOpenKasirScreen,
  onOpenMenuDetail,
  onOpenActivityDetail,
  onSeeAllActivities,
}: HomeOverviewProps) {
  const recentLogs = logs.slice(0, 5);

  return (
    <>
      <div data-gsap-item className={styles.sectionHeader}>
        <span className={styles.sectionTitle}>Operasional & Laporan</span>
      </div>

      <div data-gsap-item className={styles.quickGrid}>
        <button
          type="button"
          className={styles.quickActionCard}
          onClick={(e) => {
            triggerSpringPress(e.currentTarget, 0.95);
            onOpenStockScreen();
          }}
        >
          <IosStokIcon />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Stok Dapur</div>
            <div style={{ fontSize: 11, color: "#b45309" }}>
              {lowStocks.length > 0 ? `${lowStocks.length} menipis` : "Semua aman"}
            </div>
          </div>
        </button>

        <button
          type="button"
          className={styles.quickActionCard}
          onClick={(e) => {
            triggerSpringPress(e.currentTarget, 0.95);
            onOpenSupplierScreen();
          }}
        >
          <IosSupplierIcon />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Supplier Pasar</div>
            <div style={{ fontSize: 11, color: "#52647c" }}>Kontak & Pasar</div>
          </div>
        </button>

        {onOpenKasirScreen && (
          <button
            type="button"
            className={styles.quickActionCard}
            onClick={(e) => {
              triggerSpringPress(e.currentTarget, 0.96);
              onOpenKasirScreen();
            }}
          >
            <IosKasirIcon />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>Catat Jualan</div>
              <div style={{ fontSize: 11, color: "#0284c7", lineHeight: 1.25 }}>
                <div>Quick POS</div>
                <div>Auto Stok</div>
              </div>
            </div>
          </button>
        )}

        <button
          type="button"
          className={styles.quickActionCard}
          style={onOpenKasirScreen ? undefined : { gridColumn: "1 / -1" }}
          onClick={(e) => {
            triggerSpringPress(e.currentTarget, 0.96);
            onOpenReportScreen();
          }}
        >
          <IosLaporanIcon />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Laporan & SiBakul</div>
            <div style={{ fontSize: 11, color: "#52647c" }}>Laba & unduh CSV</div>
          </div>
        </button>
      </div>

      {lowMarginMenus.length > 0 && (
        <>
          <div data-gsap-item className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>Margin Perlu Cek</span>
          </div>
          <div data-gsap-item className={styles.card}>
            {lowMarginMenus.map((m) => {
              const margin = calcMarginPercent(m.hpp, m.sellPrice);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={styles.rowLine}
                  style={{ width: "100%", background: "transparent", borderLeft: "none", borderRight: "none", borderTop: "none", textAlign: "left", cursor: "pointer" }}
                  onClick={() => onOpenMenuDetail(m)}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{m.name}</div>
                    <div style={{ fontSize: 11.5, color: "#b45309" }}>
                      HPP {formatRp(m.hpp)} · Margin {margin}%
                    </div>
                  </div>
                  <span className={`${styles.badge} ${styles.badgeWarn}`}>Detail</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <div data-gsap-item className={styles.sectionHeader}>
        <span className={styles.sectionTitle}>Aktivitas Terkini</span>
        <button
          type="button"
          style={{ background: "none", border: "none", color: "#083d62", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          onClick={onSeeAllActivities}
        >
          Lihat Semua
        </button>
      </div>

      <div data-gsap-item className={styles.card}>
        {recentLogs.length === 0 ? (
          <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 10 }}>
            Belum ada aktivitas terbaru.
          </div>
        ) : (
          recentLogs.map((log) => (
            <button
              key={log.id}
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
                alignItems: "flex-start",
                gap: 10,
              }}
              onClick={() => onOpenActivityDetail(log)}
            >
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                <ActivityBadges type={log.type} title={log.title} showAction={false} />
                <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{log.title}</div>
                <div style={{ fontSize: 11.5, color: "#52647c" }}>{log.detail}</div>
              </div>
              <span style={{ fontSize: 11, color: "#52647c", whiteSpace: "nowrap", paddingTop: 2 }}>{log.time}</span>
            </button>
          ))
        )}
      </div>
    </>
  );
}
