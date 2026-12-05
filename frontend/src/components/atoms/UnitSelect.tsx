"use client";

import { useState } from "react";
import { XIcon } from "@/components/atoms/Icons";
import { LiquidSelect } from "@/components/atoms/LiquidSelect";
import styles from "@/styles/pawonai.module.css";

interface UnitSelectProps {
  value: string;
  onChange: (unit: string) => void;
  units: string[];
  onAddUnit?: (newUnit: string) => void;
  ariaLabel?: string;
}

export function UnitSelect({
  value,
  onChange,
  units,
  onAddUnit,
  ariaLabel = "Pilih satuan",
}: UnitSelectProps) {
  const [addingCustom, setAddingCustom] = useState(false);
  const [customUnit, setCustomUnit] = useState("");

  const options = (units.includes(value) || !value ? units : [value, ...units]).map((u) => ({
    value: u,
    label: u,
  }));

  const handleSaveCustom = () => {
    const clean = customUnit.trim().toLowerCase();
    if (!clean) return;
    onAddUnit?.(clean);
    onChange(clean);
    setCustomUnit("");
    setAddingCustom(false);
  };

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <LiquidSelect
        value={value}
        onChange={onChange}
        options={options}
        ariaLabel={ariaLabel}
        actionLabel={onAddUnit ? "+ Satuan Custom..." : undefined}
        onAction={onAddUnit ? () => setAddingCustom(true) : undefined}
      />

      {addingCustom && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            minWidth: 230,
            zIndex: 70,
            padding: 8,
            borderRadius: 16,
            background: "rgba(255, 255, 255, 0.97)",
            backdropFilter: "blur(24px) saturate(180%)",
            WebkitBackdropFilter: "blur(24px) saturate(180%)",
            border: "1px solid rgba(15, 23, 42, 0.08)",
            boxShadow: "0 16px 38px rgba(8, 61, 98, 0.18)",
            display: "flex",
            gap: 6,
            alignItems: "center",
          }}
        >
          <input
            className={styles.inputField}
            placeholder="Satuan baru (misal: ikat)"
            value={customUnit}
            onChange={(e) => setCustomUnit(e.target.value)}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="button"
            onClick={handleSaveCustom}
            disabled={!customUnit.trim()}
            className={styles.smallIconBtn}
            style={{
              width: "auto",
              padding: "0 10px",
              height: 40,
              background: "#083d62",
              color: "#ffffff",
              fontSize: 11.5,
              fontWeight: 700,
              borderRadius: 10,
            }}
          >
            OK
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingCustom(false);
              setCustomUnit("");
            }}
            className={styles.smallIconBtn}
            style={{ height: 40, fontSize: 12 }}
            aria-label="Batal tambah satuan"
          >
            <XIcon size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
