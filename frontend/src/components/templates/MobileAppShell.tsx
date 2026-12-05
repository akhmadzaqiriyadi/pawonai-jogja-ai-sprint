"use client";

import type { ReactNode, RefObject } from "react";
import {
  FloatingPawonAiFab,
  LiquidBottomDock,
  LiquidHeader,
  LiquidToast,
  OfflineSyncIndicator,
} from "@/components/molecules";
import styles from "@/styles/pawonai.module.css";
import type { TabId } from "@/types/pawonai";

interface MobileAppShellProps {
  activeTab: TabId;
  headerTitle?: string;
  headerGreeting?: string;
  headerTimeWib?: string;
  headerSimulatedTime?: boolean;
  hideChrome?: boolean;
  unreadCount?: number;
  toastMessage?: string | null;
  onTabChange: (tab: TabId) => void;
  onNotifClick: () => void;
  onAddClick: () => void;
  onAiClick?: () => void;
  shellRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  sheets?: ReactNode;
}

export function MobileAppShell({
  activeTab,
  headerTitle,
  headerGreeting,
  headerTimeWib,
  headerSimulatedTime = false,
  hideChrome = false,
  unreadCount = 0,
  toastMessage = null,
  onTabChange,
  onNotifClick,
  onAddClick,
  onAiClick,
  shellRef,
  children,
  sheets,
}: MobileAppShellProps) {
  return (
    <main className={styles.stage}>
      <div className={styles.topSafeShield} aria-hidden="true" />
      <LiquidToast message={toastMessage} />
      <div
        ref={shellRef}
        className={`${styles.mobileShell} ${hideChrome ? styles.mobileShellSub : ""}`}
      >
        {!hideChrome && (
          <LiquidHeader
            title={headerTitle}
            greeting={headerGreeting}
            timeWib={headerTimeWib}
            isSimulatedTime={headerSimulatedTime}
            unreadCount={unreadCount}
            onNotifClick={onNotifClick}
            onAddClick={onAddClick}
          />
        )}

        <div className={styles.content}>
          <OfflineSyncIndicator />
          {children}
        </div>

        {!hideChrome && activeTab !== "scan" && onAiClick && (
          <FloatingPawonAiFab onClick={onAiClick} />
        )}
        {!hideChrome && <LiquidBottomDock activeTab={activeTab} onChange={onTabChange} />}
        {sheets}
      </div>
    </main>
  );
}
