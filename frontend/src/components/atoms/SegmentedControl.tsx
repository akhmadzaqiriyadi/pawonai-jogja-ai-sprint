"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import styles from "@/styles/pawonai.module.css";

gsap.registerPlugin(useGSAP);

interface Option<T extends string> {
  id: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const activeIdx = Math.max(0, options.findIndex((o) => o.id === value));

  useGSAP(
    () => {
      if (!pillRef.current) return;
      gsap.to(pillRef.current, {
        xPercent: activeIdx * 100,
        duration: 0.44,
        ease: "elastic.out(1, 0.78)",
      });
    },
    { dependencies: [activeIdx], scope: wrapRef }
  );

  return (
    <div
      ref={wrapRef}
      className={`${styles.segmented} ${fullWidth ? styles.segmentedFull : ""}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
      role="tablist"
      aria-label={ariaLabel}
    >
      <div
        ref={pillRef}
        className={styles.segPillIndicator}
        style={{ width: `calc((100% - 8px) / ${options.length})` }}
        aria-hidden="true"
      />
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          className={`${styles.segBtn} ${value === opt.id ? styles.segBtnActive : ""}`}
          onClick={() => onChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
