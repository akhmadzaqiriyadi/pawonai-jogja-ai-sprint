"use client";

import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import styles from "@/styles/pawonai.module.css";
import { AiCopilotChat } from "./AiCopilotChat";

gsap.registerPlugin(useGSAP);

function PawonChatOverlayContent({ onClose }: { onClose: () => void }) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const pushedHistoryRef = useRef(false);
  const ignorePopRef = useRef(false);

  useGSAP(() => {
    const backdrop = backdropRef.current;
    const panel = panelRef.current;
    if (!panel && !backdrop) return;

    gsap.killTweensOf([backdrop, panel]);
    const tl = gsap.timeline({ defaults: { force3D: true } });
    if (backdrop) {
      tl.fromTo(
        backdrop,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: "power2.out" },
        0
      );
    }
    if (panel) {
      tl.fromTo(
        panel,
        { xPercent: 100, x: 0 },
        { xPercent: 0, x: 0, duration: 0.34, ease: "expo.out" },
        0
      );
    }
  });

  const runCloseAnimation = useCallback(
    (popHistory: boolean) => {
      if (closingRef.current) return;
      closingRef.current = true;

      const finish = () => {
        if (popHistory && pushedHistoryRef.current && typeof window !== "undefined") {
          pushedHistoryRef.current = false;
          ignorePopRef.current = true;
          window.history.back();
        }
        onClose();
      };

      const backdrop = backdropRef.current;
      const panel = panelRef.current;
      gsap.killTweensOf([backdrop, panel]);

      if (!panel) {
        finish();
        return;
      }

      const tl = gsap.timeline({
        defaults: { force3D: true },
        onComplete: finish,
      });
      if (backdrop) {
        tl.to(backdrop, { opacity: 0, duration: 0.18, ease: "power2.out" }, 0);
      }
      tl.to(panel, { xPercent: 100, x: 0, duration: 0.24, ease: "power3.out" }, 0);
    },
    [onClose]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.history.pushState({ pawonChatOverlay: true }, "");
    pushedHistoryRef.current = true;

    const onPopState = () => {
      if (ignorePopRef.current) {
        ignorePopRef.current = false;
        return;
      }
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        runCloseAnimation(false);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (
        pushedHistoryRef.current &&
        (window.history.state as { pawonChatOverlay?: boolean } | null)?.pawonChatOverlay
      ) {
        pushedHistoryRef.current = false;
        window.history.replaceState(null, "");
      }
    };
  }, [runCloseAnimation]);

  return (
    <>
      <div
        ref={backdropRef}
        className={styles.waOverlayBackdrop}
        aria-hidden="true"
        onClick={() => runCloseAnimation(true)}
      />
      <div className={styles.waOverlayStage} role="dialog" aria-modal="true" aria-label="Asisten PawonAI">
        <div ref={panelRef} className={styles.waOverlayPanel}>
          <AiCopilotChat overlayMode onBack={() => runCloseAnimation(true)} />
        </div>
      </div>
    </>
  );
}

export function PawonChatOverlay() {
  const chatOpen = usePawonUiStore((s) => s.chatOpen);
  const closeChat = usePawonUiStore((s) => s.closeChat);

  if (!chatOpen) return null;
  return <PawonChatOverlayContent onClose={closeChat} />;
}
