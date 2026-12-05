"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { triggerSpringPress } from "@/lib/animations";
import styles from "@/styles/pawonai.module.css";

interface LiquidButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "glass" | "primary";
  children: ReactNode;
}

export function LiquidButton({
  variant = "glass",
  className = "",
  onClick,
  children,
  ...rest
}: LiquidButtonProps) {
  const baseClass = variant === "primary" ? styles.liquidPrimaryBtn : styles.glassBtn;

  return (
    <button
      type="button"
      className={`${baseClass} ${className}`.trim()}
      onClick={(e) => {
        triggerSpringPress(e.currentTarget);
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
