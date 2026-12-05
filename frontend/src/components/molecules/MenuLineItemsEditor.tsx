"use client";

import { LiquidSelect, TrashIcon } from "@/components/atoms";
import styles from "@/styles/pawonai.module.css";
import { formatRp, type MenuItem } from "@/types/pawonai";

export interface EditableMenuLine {
  productId: string;
  productName: string;
  unitPrice: number;
  qty: number;
}

interface MenuLineItemsEditorProps {
  lines: EditableMenuLine[];
  menus: MenuItem[];
  onChangeLines: (next: EditableMenuLine[]) => void;
  ariaPrefix?: string;
}

/**
 * Reusable menu line-item stepper + add-menu selector shared by Order and Sale inline editors.
 */
export function MenuLineItemsEditor({
  lines,
  menus,
  onChangeLines,
  ariaPrefix = "item",
}: MenuLineItemsEditorProps) {
  const existingIds = new Set(lines.map((l) => l.productId));
  const availableMenus = menus.filter((m) => !existingIds.has(m.id));

  const adjustLineQty = (productId: string, delta: number) => {
    onChangeLines(
      lines.map((l) =>
        l.productId === productId ? { ...l, qty: Math.max(1, l.qty + delta) } : l
      )
    );
  };

  const removeLine = (productId: string) => {
    onChangeLines(lines.filter((l) => l.productId !== productId));
  };

  const addMenuLine = (productId: string) => {
    const menu = menus.find((m) => m.id === productId);
    if (!menu) return;
    const existing = lines.find((l) => l.productId === menu.id);
    if (existing) {
      adjustLineQty(menu.id, 1);
      return;
    }
    onChangeLines([
      ...lines,
      {
        productId: menu.id,
        productName: menu.name,
        unitPrice: menu.sellPrice,
        qty: 1,
      },
    ]);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {lines.map((line) => (
        <div
          key={line.productId}
          className={styles.rowLine}
          style={{ gap: 8, alignItems: "center" }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 650, color: "#08182e" }}>
              {line.productName}
            </div>
            <div style={{ fontSize: 11, color: "#52647c" }}>
              {formatRp(line.unitPrice)} × {line.qty} ={" "}
              <strong style={{ color: "#083d62" }}>
                {formatRp(Math.round(line.unitPrice * line.qty))}
              </strong>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className={styles.smallIconBtn}
              aria-label={`Kurangi ${ariaPrefix} ${line.productName}`}
              onClick={() => adjustLineQty(line.productId, -1)}
              disabled={line.qty <= 1}
            >
              −
            </button>
            <span
              style={{
                minWidth: 20,
                textAlign: "center",
                fontSize: 13,
                fontWeight: 700,
                color: "#08182e",
              }}
            >
              {line.qty}
            </span>
            <button
              type="button"
              className={styles.smallIconBtn}
              aria-label={`Tambah ${ariaPrefix} ${line.productName}`}
              style={{ background: "rgba(14, 165, 233, 0.16)", color: "#0369a1" }}
              onClick={() => adjustLineQty(line.productId, 1)}
            >
              +
            </button>
            <button
              type="button"
              className={styles.smallIconBtn}
              aria-label={`Hapus ${ariaPrefix} ${line.productName}`}
              style={{ color: "#b91c1c" }}
              disabled={lines.length <= 1}
              onClick={() => removeLine(line.productId)}
            >
              <TrashIcon />
            </button>
          </div>
        </div>
      ))}

      {availableMenus.length > 0 && (
        <LiquidSelect
          value=""
          onChange={addMenuLine}
          options={availableMenus.map((m) => ({
            value: m.id,
            label: `${m.name} (${formatRp(m.sellPrice)})`,
          }))}
          placeholder="+ Tambah menu lain..."
          ariaLabel={`Tambah menu ke ${ariaPrefix}`}
        />
      )}
    </div>
  );
}
