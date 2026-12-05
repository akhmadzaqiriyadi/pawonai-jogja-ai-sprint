"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import styles from "@/styles/pawonai.module.css";

gsap.registerPlugin(useGSAP);

interface LiquidToastProps {
  message: string | null;
}

export function LiquidToast({ message }: LiquidToastProps) {
  const pillRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!message || !pillRef.current) return;
      gsap.fromTo(
        pillRef.current,
        { y: -16, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 0.34, ease: "power3.out" }
      );
    },
    { dependencies: [message] }
  );

  if (!message) return null;

  return (
    <div className={styles.toastWrap} role="status" aria-live="polite">
      <div ref={pillRef} className={styles.toastPill}>
        <span>{message}</span>
        <span style={{ color: "#0d7a5f", fontWeight: 750 }}>OK</span>
      </div>
    </div>
  );
}
