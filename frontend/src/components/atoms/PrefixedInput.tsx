"use client";

import type { InputHTMLAttributes } from "react";
import styles from "@/styles/pawonai.module.css";

interface PrefixedInputProps extends InputHTMLAttributes<HTMLInputElement> {
  prefix?: string;
  suffix?: string;
}

export function PrefixedInput({
  prefix,
  suffix,
  className = "",
  style,
  ...rest
}: PrefixedInputProps) {
  return (
    <div
      className={`${styles.inputField} ${className}`.trim()}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "0 12px",
        minHeight: 42,
        ...style,
      }}
    >
      {prefix && (
        <span
          style={{
            fontSize: 12.5,
            fontWeight: 750,
            color: "#083d62",
            paddingRight: 8,
            borderRight: "1px solid rgba(15, 23, 42, 0.12)",
            whiteSpace: "nowrap",
            userSelect: "none",
          }}
        >
          {prefix}
        </span>
      )}
      <input
        {...rest}
        style={{
          flex: 1,
          minWidth: 0,
          border: "none",
          background: "transparent",
          outline: "none",
          fontSize: 13.5,
          color: "#08182e",
          padding: "9px 0",
        }}
      />
      {suffix && (
        <span
          style={{
            fontSize: 12.5,
            fontWeight: 750,
            color: "#52647c",
            paddingLeft: 6,
            whiteSpace: "nowrap",
            userSelect: "none",
          }}
        >
          {suffix}
        </span>
      )}
    </div>
  );
}
