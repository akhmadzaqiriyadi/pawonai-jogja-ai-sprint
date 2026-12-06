"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import styles from "@/styles/pawonai.module.css";
import { formatRp } from "@/types/pawonai";

gsap.registerPlugin(useGSAP, ScrollTrigger);

interface HeroMarginCardProps {
  outletName: string;
  avgMargin: number;
  dailyRevenue: number;
  activeMenuCount: number;
  netProfit: number;
}

export function HeroMarginCard({
  outletName,
  avgMargin,
  dailyRevenue,
  activeMenuCount,
  netProfit,
}: HeroMarginCardProps) {
  const heroRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!heroRef.current) return;
      gsap.to(heroRef.current, {
        scale: 0.95,
        opacity: 0.88,
        ease: "none",
        scrollTrigger: {
          trigger: heroRef.current,
          start: "top 76px",
          end: "bottom top",
          scrub: true,
        },
      });
    },
    { scope: heroRef }
  );

  const [storeTitle, storeAddress] = outletName.split("·").map((s) => s.trim());

  return (
    <div ref={heroRef} className={styles.heroCard}>
      <div className={styles.heroTop}>
        <div className={styles.heroKickerWrap}>
          <div className={styles.heroKicker}>{storeTitle || outletName}</div>
          {storeAddress && <div className={styles.heroSubKicker}>{storeAddress}</div>}
        </div>
        <div className={styles.livePill}>HPP Otomatis</div>
      </div>
      <div className={styles.heroValueRow}>
        <span className={styles.heroValue}>{avgMargin}%</span>
        <span className={styles.heroValueLabel}>Rata-rata Margin</span>
      </div>
      <div className={styles.heroMetaRow}>
        <div>
          <div className={styles.heroMetricLabel}>Omzet Hari Ini</div>
          <div className={styles.heroMetricVal}>{formatRp(dailyRevenue)}</div>
        </div>
        <div>
          <div className={styles.heroMetricLabel}>Menu Aktif</div>
          <div className={styles.heroMetricVal}>{activeMenuCount} Menu</div>
        </div>
        <div>
          <div className={styles.heroMetricLabel}>Laba Bersih</div>
          <div className={styles.heroMetricVal}>{formatRp(netProfit)}</div>
        </div>
      </div>
    </div>
  );
}
