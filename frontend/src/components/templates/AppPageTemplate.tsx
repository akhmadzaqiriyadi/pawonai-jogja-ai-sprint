"use client";

import { Suspense, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { MobileAppShell } from "@/components/templates/MobileAppShell";
import { usePawonai } from "@/context/PawonaiContext";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import type { TabId } from "@/types/pawonai";

gsap.registerPlugin(useGSAP);

const TAB_ROUTES: Record<TabId, string> = {
  home: "/",
  dapur: "/dapur",
  scan: "/scan",
  belanja: "/belanja",
  akun: "/akun",
};

function getTabFromPath(pathname: string): TabId {
  if (pathname.startsWith("/dapur")) return "dapur";
  if (pathname.startsWith("/scan")) return "scan";
  if (pathname.startsWith("/belanja")) return "belanja";
  if (pathname.startsWith("/akun")) return "akun";
  return "home";
}

interface AppPageTemplateProps {
  hideChrome?: boolean;
  animDeps?: unknown[];
  children: ReactNode;
}

export function AppPageTemplate({
  hideChrome = false,
  animDeps = [],
  children,
}: AppPageTemplateProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { unreadCount, toast, profile, demoClock } = usePawonai();
  const openChat = usePawonUiStore((s) => s.openChat);
  const contentRef = useRef<HTMLDivElement>(null);

  const activeTab = getTabFromPath(pathname);

  useGSAP(
    () => {
      if (!contentRef.current) return;
      const items = contentRef.current.querySelectorAll("[data-gsap-item]");
      if (!items.length) return;
      gsap.fromTo(
        items,
        { y: 16, opacity: 0, scale: 0.98 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.42,
          stagger: 0.055,
          ease: "power3.out",
          clearProps: "transform",
        }
      );
    },
    { dependencies: [pathname, ...animDeps], scope: contentRef }
  );

  return (
    <MobileAppShell
      activeTab={activeTab}
      headerTitle={profile.owner}
      headerGreeting={demoClock?.greeting}
      headerTimeWib={demoClock?.effectiveTimeWib}
      headerSimulatedTime={demoClock?.isSimulated}
      hideChrome={hideChrome}
      unreadCount={unreadCount}
      toastMessage={toast}
      onTabChange={(nextTab) => router.push(TAB_ROUTES[nextTab])}
      onNotifClick={() => router.push("/notifikasi")}
      onAddClick={() => router.push("/menu/tambah")}
      onAiClick={openChat}
    >
      <section ref={contentRef} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Suspense fallback={null}>{children}</Suspense>
      </section>
    </MobileAppShell>
  );
}
