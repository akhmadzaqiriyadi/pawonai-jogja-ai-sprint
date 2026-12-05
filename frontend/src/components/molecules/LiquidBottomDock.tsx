"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { TabIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import type { TabId } from "@/types/pawonai";

gsap.registerPlugin(useGSAP);

const TABS: TabId[] = ["home", "dapur", "belanja", "akun"];

interface LiquidBottomDockProps {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
}

export function LiquidBottomDock({ activeTab, onChange }: LiquidBottomDockProps) {
  const dockRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);

  const activeIdx = TABS.indexOf(activeTab);

  useGSAP(
    () => {
      if (!indicatorRef.current) return;
      if (activeIdx < 0) {
        gsap.to(indicatorRef.current, { opacity: 0, duration: 0.25 });
        return;
      }
      gsap.to(indicatorRef.current, {
        xPercent: activeIdx * 100,
        opacity: 1,
        duration: 0.52,
        ease: "elastic.out(1, 0.72)",
      });
    },
    { dependencies: [activeIdx], scope: dockRef }
  );

  return (
    <nav ref={dockRef} className={styles.floatingDock} aria-label="Navigasi Utama">
      <div className={styles.liquidTabBar5}>
        <div ref={indicatorRef} className={styles.slidingIndicator5} aria-hidden="true" />

        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "home" ? styles.tabBtnActive : ""}`}
          onClick={() => onChange("home")}
        >
          <TabIcon id="home" active={activeTab === "home"} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "dapur" ? styles.tabBtnActive : ""}`}
          onClick={() => onChange("dapur")}
        >
          <TabIcon id="dapur" active={activeTab === "dapur"} />
          <span>Dapur</span>
        </button>

        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "belanja" ? styles.tabBtnActive : ""}`}
          onClick={() => onChange("belanja")}
        >
          <TabIcon id="belanja" active={activeTab === "belanja"} />
          <span>Belanja</span>
        </button>

        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "akun" ? styles.tabBtnActive : ""}`}
          onClick={() => onChange("akun")}
        >
          <TabIcon id="akun" active={activeTab === "akun"} />
          <span>Akun</span>
        </button>
      </div>
    </nav>
  );
}
