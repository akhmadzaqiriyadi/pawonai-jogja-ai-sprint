"use client";

import type { ReactNode } from "react";

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}

export function FormField({ label, required = false, error, children }: FormFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <label
        style={{
          fontSize: 11.5,
          fontWeight: 650,
          color: "#52647c",
          display: "flex",
          alignItems: "center",
          gap: 3,
        }}
      >
        <span>{label}</span>
        {required && (
          <span style={{ color: "#dc2626", fontWeight: 800 }} aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <span style={{ fontSize: 11, fontWeight: 600, color: "#b91c1c" }}>{error}</span>
      )}
    </div>
  );
}
