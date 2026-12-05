"use client";

import type { MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon } from "@/components/atoms/Icons";
import { triggerSpringPress } from "@/lib/animations";
import styles from "@/styles/pawonai.module.css";

interface BackButtonProps {
  label?: string;
  onClick?: () => void;
  fallbackHref?: string;
  iconOnly?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function BackButton({
  label = "Kembali",
  onClick,
  fallbackHref = "/",
  iconOnly = false,
  className = "",
  ariaLabel,
}: BackButtonProps) {
  const router = useRouter();

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    triggerSpringPress(e.currentTarget, 0.94);
    if (onClick) {
      onClick();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <button
      type="button"
      className={`${styles.backBtn} ${className}`.trim()}
      onClick={handleClick}
      aria-label={ariaLabel || label}
    >
      <ChevronLeftIcon />
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
