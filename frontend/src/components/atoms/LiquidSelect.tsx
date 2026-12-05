"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import styles from "@/styles/pawonai.module.css";

gsap.registerPlugin(useGSAP);

export interface LiquidSelectOption {
  value: string;
  label: string;
}

interface LiquidSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: LiquidSelectOption[];
  placeholder?: string;
  actionLabel?: string;
  onAction?: () => void;
  ariaLabel?: string;
}

export function LiquidSelect({
  value,
  onChange,
  options,
  placeholder = "Pilih...",
  actionLabel,
  onAction,
  ariaLabel = "Dropdown pilihan",
}: LiquidSelectProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  useGSAP(
    () => {
      if (!open || !menuRef.current) return;
      gsap.fromTo(
        menuRef.current,
        { y: -6, opacity: 0, scale: 0.97 },
        { y: 0, opacity: 1, scale: 1, duration: 0.22, ease: "power2.out" }
      );
    },
    { dependencies: [open] }
  );

  const selectedLabel = options.find((o) => o.value === value)?.label || value || placeholder;

  return (
    <div ref={wrapRef} style={{ position: "relative", width: "100%" }}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        className={styles.inputField}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: value ? "#08182e" : "#52647c",
            fontWeight: 600,
          }}
        >
          {selectedLabel}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#52647c"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            flexShrink: 0,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            minWidth: 180,
            width: "max-content",
            maxWidth: "min(260px, 80vw)",
            maxHeight: 232,
            overflowY: "auto",
            zIndex: 80,
            padding: 6,
            borderRadius: 16,
            background: "rgba(255, 255, 255, 0.99)",
            backdropFilter: "blur(24px) saturate(180%)",
            WebkitBackdropFilter: "blur(24px) saturate(180%)",
            border: "1px solid rgba(15, 23, 42, 0.1)",
            boxShadow: "0 18px 42px rgba(8, 61, 98, 0.2)",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "none",
                  background: active ? "rgba(8, 61, 98, 0.1)" : "transparent",
                  color: active ? "#083d62" : "#08182e",
                  fontSize: 13,
                  fontWeight: active ? 700 : 550,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span>{opt.label}</span>
                {active && (
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#083d62"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
          {actionLabel && onAction && (
            <>
              <div
                style={{
                  margin: "4px 4px 2px",
                  borderTop: "1px dashed rgba(8, 61, 98, 0.18)",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onAction();
                }}
                style={{
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "none",
                  background: "transparent",
                  color: "#083d62",
                  fontSize: 12.5,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                {actionLabel}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
