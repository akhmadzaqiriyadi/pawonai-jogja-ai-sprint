"use client";

import { useState } from "react";
import {
  EditIcon,
  FormField,
  LiquidButton,
  LiquidSelect,
  PrefixedInput,
  TrashIcon,
} from "@/components/atoms";
import { blockNonNumericKey, getFirstZodError, purchaseEditSchema } from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import {
  formatRp,
  type MasterIngredient,
  type PurchaseRecord,
} from "@/types/pawonai";

const PURCHASE_SOURCE_LABEL: Record<string, string> = {
  receipt_photo: "Foto Nota",
  voice_note: "Voice AI",
  manual: "Manual",
};

interface PurchaseHistoryPanelProps {
  purchases: PurchaseRecord[];
  ingredients: MasterIngredient[];
  onUpdate: (
    purchase: PurchaseRecord,
    payload: {
      rawTranscript: string;
      items: { ingredientId: string; qty: number; unitPrice: number }[];
    }
  ) => Promise<void>;
  onDelete: (purchase: PurchaseRecord) => void;
}

interface EditablePurchaseLine {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qtyStr: string;
  unitPriceStr: string;
}

interface PurchaseEditorProps {
  purchase: PurchaseRecord;
  ingredients: MasterIngredient[];
  onCancel: () => void;
  onSave: (payload: {
    rawTranscript: string;
    items: { ingredientId: string; qty: number; unitPrice: number }[];
  }) => Promise<void>;
}

function sanitizeDecimal(raw: string): string {
  const cleaned = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  return parts.length <= 2 ? cleaned : `${parts[0]}.${parts.slice(1).join("")}`;
}

function PurchaseEditor({ purchase, ingredients, onCancel, onSave }: PurchaseEditorProps) {
  const [rawTranscript, setRawTranscript] = useState(
    purchase.rawTranscript || "Pembelian bahan dapur"
  );
  const [lines, setLines] = useState<EditablePurchaseLine[]>(() =>
    purchase.items.map((it) => ({
      ingredientId: it.ingredientId,
      ingredientName: it.ingredientName,
      unit: it.unit,
      qtyStr: String(it.qty),
      unitPriceStr: String(it.unitPrice),
    }))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const existingIds = new Set(lines.map((l) => l.ingredientId));
  const availableIngredients = ingredients.filter((i) => !existingIds.has(i.id));

  const updateLine = (
    ingredientId: string,
    patch: Partial<Pick<EditablePurchaseLine, "qtyStr" | "unitPriceStr">>
  ) => {
    setLines((prev) =>
      prev.map((l) => (l.ingredientId === ingredientId ? { ...l, ...patch } : l))
    );
  };

  const addIngredientLine = (ingredientId: string) => {
    const ing = ingredients.find((i) => i.id === ingredientId);
    if (!ing) return;
    setLines((prev) => [
      ...prev,
      {
        ingredientId: ing.id,
        ingredientName: ing.name,
        unit: ing.unit,
        qtyStr: "1",
        unitPriceStr: String(ing.pricePerUnit || 0),
      },
    ]);
  };

  const previewTotal = lines.reduce((acc, l) => {
    const qty = Number(l.qtyStr) || 0;
    const price = Number(l.unitPriceStr) || 0;
    return acc + Math.round(qty * price);
  }, 0);

  const handleSave = async () => {
    const parsed = purchaseEditSchema.safeParse({
      rawTranscript,
      items: lines.map((l) => ({
        ingredientId: l.ingredientId,
        qty: Number(l.qtyStr),
        unitPrice: Number(l.unitPriceStr),
      })),
    });
    if (!parsed.success) {
      setError(getFirstZodError(parsed.error));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(parsed.data);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "#0369a1" }}>
          KOREKSI NOTA BELANJA
        </span>
        <button
          type="button"
          onClick={onCancel}
          style={{
            background: "none",
            border: "none",
            color: "#52647c",
            fontSize: 12,
            fontWeight: 650,
            cursor: "pointer",
          }}
        >
          Batal
        </button>
      </div>

      <FormField label="Keterangan / Toko Nota" required>
        <input
          className={styles.inputField}
          value={rawTranscript}
          onChange={(e) => setRawTranscript(e.target.value)}
          placeholder="Misal: Nota Kios Pak Slamet"
        />
      </FormField>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {lines.map((line) => (
          <div
            key={line.ingredientId}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: 8,
              borderRadius: 12,
              background: "rgba(255, 255, 255, 0.55)",
              border: "1px solid rgba(8, 61, 98, 0.1)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: "#08182e" }}>
                {line.ingredientName} ({line.unit})
              </span>
              <button
                type="button"
                className={styles.smallIconBtn}
                style={{ color: "#b91c1c" }}
                aria-label={`Hapus bahan ${line.ingredientName}`}
                disabled={lines.length <= 1}
                onClick={() =>
                  setLines((prev) => prev.filter((l) => l.ingredientId !== line.ingredientId))
                }
              >
                <TrashIcon />
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 8 }}>
              <FormField label={`Qty (${line.unit})`}>
                <input
                  className={styles.inputField}
                  type="text"
                  inputMode="decimal"
                  aria-label={`Qty ${line.ingredientName}`}
                  value={line.qtyStr}
                  onChange={(e) =>
                    updateLine(line.ingredientId, { qtyStr: sanitizeDecimal(e.target.value) })
                  }
                />
              </FormField>
              <FormField label={`Harga/${line.unit}`}>
                <PrefixedInput
                  prefix="Rp"
                  type="text"
                  inputMode="numeric"
                  aria-label={`Harga ${line.ingredientName}`}
                  onKeyDown={blockNonNumericKey}
                  value={line.unitPriceStr}
                  onChange={(e) =>
                    updateLine(line.ingredientId, {
                      unitPriceStr: e.target.value.replace(/\D/g, ""),
                    })
                  }
                />
              </FormField>
            </div>
          </div>
        ))}
      </div>

      {availableIngredients.length > 0 && (
        <LiquidSelect
          value=""
          onChange={addIngredientLine}
          options={availableIngredients.map((i) => ({
            value: i.id,
            label: `${i.name} (${formatRp(i.pricePerUnit)}/${i.unit})`,
          }))}
          placeholder="+ Tambah bahan lain ke nota..."
          ariaLabel="Tambah bahan ke nota"
        />
      )}

      <div className={styles.rowLine}>
        <span>Total Nota Baru</span>
        <strong style={{ color: "#083d62" }}>{formatRp(previewTotal)}</strong>
      </div>

      {error && (
        <div style={{ fontSize: 12, fontWeight: 650, color: "#b91c1c" }}>{error}</div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <LiquidButton
          variant="glass"
          style={{ flex: 1, minHeight: 36, fontSize: 12.5 }}
          onClick={onCancel}
          disabled={saving}
        >
          Batal
        </LiquidButton>
        <LiquidButton
          variant="primary"
          style={{ flex: 2, minHeight: 36, fontSize: 12.5 }}
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? "Menyimpan..." : "Simpan Koreksi & Stok"}
        </LiquidButton>
      </div>
    </div>
  );
}

export function PurchaseHistoryPanel({
  purchases,
  ingredients,
  onUpdate,
  onDelete,
}: PurchaseHistoryPanelProps) {
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);

  if (purchases.length === 0) {
    return (
      <div data-gsap-item className={styles.card}>
        <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 12 }}>
          Belum ada riwayat pembelian atau scan nota.
        </div>
      </div>
    );
  }

  return (
    <div data-gsap-item style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {purchases.map((p) => {
        const isEditing = editingPurchaseId === p.id;
        return (
          <div key={p.id} className={styles.card} style={{ gap: 8 }}>
            {isEditing ? (
              <PurchaseEditor
                purchase={p}
                ingredients={ingredients}
                onCancel={() => setEditingPurchaseId(null)}
                onSave={async (payload) => {
                  await onUpdate(p, payload);
                  setEditingPurchaseId(null);
                }}
              />
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className={styles.badge} style={{ fontSize: 10.5 }}>
                        {PURCHASE_SOURCE_LABEL[p.sourceType] ?? p.sourceType}
                      </span>
                      <span style={{ fontSize: 11, color: "#52647c" }}>{p.time}</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e", marginTop: 4 }}>
                      {p.rawTranscript || "Pembelian bahan dapur"}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <strong style={{ color: "#083d62", fontSize: 13.5 }}>
                      {formatRp(p.totalSpent)}
                    </strong>
                    <button
                      type="button"
                      className={styles.smallIconBtn}
                      aria-label={`Edit riwayat nota ${p.rawTranscript || p.id}`}
                      onClick={() => setEditingPurchaseId(p.id)}
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className={styles.smallIconBtn}
                      style={{ color: "#b91c1c" }}
                      aria-label={`Hapus riwayat nota ${p.rawTranscript || p.id}`}
                      onClick={() => onDelete(p)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
                {p.items.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {p.items.map((it) => (
                      <div key={`${p.id}-${it.ingredientId}`} className={styles.rowLine}>
                        <span style={{ fontSize: 12 }}>
                          {it.ingredientName} ({it.qty} {it.unit})
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 650 }}>
                          {formatRp(it.unitPrice)}/{it.unit}
                          {it.priceDeltaPct !== 0 && (
                            <span
                              style={{
                                marginLeft: 6,
                                color: it.priceDeltaPct > 0 ? "#b45309" : "#047857",
                                fontSize: 11,
                              }}
                            >
                              {it.priceDeltaPct > 0 ? `+${it.priceDeltaPct}%` : `${it.priceDeltaPct}%`}
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
