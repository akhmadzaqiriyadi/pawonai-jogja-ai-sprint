"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { triggerSpringPress } from "@/lib/animations";

interface FloatingPawonAiFabProps {
  onClick: () => void;
}

export function FloatingPawonAiFab({ onClick }: FloatingPawonAiFabProps) {
  const [collapsed, setCollapsed] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    lastScrollY.current = window.scrollY;

    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY <= 24) {
        setCollapsed(false);
      } else if (currentY > lastScrollY.current + 4) {
        setCollapsed(true);
      } else if (currentY < lastScrollY.current - 8) {
        setCollapsed(false);
      }
      lastScrollY.current = currentY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        bottom: "calc(96px + env(safe-area-inset-bottom))",
        left: "50%",
        transform: "translateX(-50%)",
        width: "100%",
        maxWidth: 440,
        paddingRight: 16,
        display: "flex",
        justifyContent: "flex-end",
        pointerEvents: "none",
        zIndex: 45,
      }}
    >
      <button
        type="button"
        aria-label="Buka Asisten PawonAI"
        onClick={(e) => {
          triggerSpringPress(e.currentTarget, 0.92);
          onClick();
        }}
        style={{
          pointerEvents: "auto",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          height: 56,
          minWidth: 56,
          padding: collapsed ? "0 10px" : "0 18px 0 10px",
          borderRadius: 999,
          border: "1px solid rgba(255, 255, 255, 0.72)",
          background: "rgba(255, 255, 255, 0.52)",
          backdropFilter: "blur(26px) saturate(210%)",
          WebkitBackdropFilter: "blur(26px) saturate(210%)",
          boxShadow:
            "inset 0 1.5px 1.5px rgba(255, 255, 255, 0.9), 0 12px 28px rgba(8, 61, 98, 0.16)",
          cursor: "pointer",
          transition: "padding 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <Image
          src="/icons/icon-192.png"
          alt="Logo PawonAI"
          width={36}
          height={36}
          style={{ borderRadius: 999, objectFit: "cover", flexShrink: 0 }}
        />
        <span
          style={{
            overflow: "hidden",
            whiteSpace: "nowrap",
            maxWidth: collapsed ? 0 : 120,
            opacity: collapsed ? 0 : 1,
            marginLeft: collapsed ? 0 : 9,
            fontSize: 14.5,
            fontWeight: 800,
            letterSpacing: "-0.015em",
            color: "#083d62",
            transition:
              "max-width 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease, margin-left 0.28s ease",
          }}
        >
          Pawon<span style={{ color: "#e5a000" }}>AI</span>
        </span>
      </button>
    </div>
  );
}
