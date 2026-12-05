"use client";

import { useState } from "react";
import { EditIcon, FormField, LiquidButton, TrashIcon } from "@/components/atoms";
import { MenuLineItemsEditor, type EditableMenuLine } from "@/components/molecules";
import { getFirstZodError, orderEditSchema } from "@/lib/validation";
import styles from "@/styles/pawonai.module.css";
import {
  formatRp,
  type MenuItem,
  type OrderRecord,
  type OrderStatus,
} from "@/types/pawonai";

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; color: string; bg: string }
> = {
  pending: { label: "Pending", color: "#b45309", bg: "rgba(245, 158, 11, 0.16)" },
  confirmed: { label: "Dikonfirmasi", color: "#1d4ed8", bg: "rgba(59, 130, 246, 0.14)" },
  completed: { label: "Selesai", color: "#047857", bg: "rgba(16, 185, 129, 0.14)" },
};

interface OrdersPanelProps {
  orders: OrderRecord[];
  menus: MenuItem[];
  isParsing: boolean;
  onParseOrders: (rawText: string) => Promise<void>;
  onUpdateOrder: (
    order: OrderRecord,
    payload: { customerName: string; rawText: string; items: { productId: string; qty: number }[] }
  ) => Promise<void>;
  onUpdateStatus: (order: OrderRecord, status: OrderStatus) => void;
  onLoadToPos: (order: OrderRecord) => void;
  onDeleteOrder: (order: OrderRecord) => void;
}

interface OrderEditorProps {
  order: OrderRecord;
  menus: MenuItem[];
  onCancel: () => void;
  onSave: (payload: {
    customerName: string;
    rawText: string;
    items: { productId: string; qty: number }[];
  }) => Promise<void>;
}

function OrderEditor({ order, menus, onCancel, onSave }: OrderEditorProps) {
  const [customerName, setCustomerName] = useState(order.customerName);
  const [rawText, setRawText] = useState(order.rawText);
  const [lines, setLines] = useState<EditableMenuLine[]>(() =>
    order.items.map((it) => ({
      productId: it.productId,
      productName: it.productName,
      unitPrice: it.qty > 0 ? Math.round(it.subtotal / it.qty) : 0,
      qty: it.qty,
    }))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewTotal = lines.reduce(
    (acc, l) => acc + Math.round(l.unitPrice * l.qty),
    0
  );

  const handleSave = async () => {
    const parsed = orderEditSchema.safeParse({
      customerName,
      rawText,
      items: lines.map((l) => ({ productId: l.productId, qty: l.qty })),
    });
    if (!parsed.success) {
      setError(getFirstZodError(parsed.error));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        customerName: parsed.data.customerName,
        rawText: parsed.data.rawText ?? "",
        items: parsed.data.items,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "#0369a1" }}>
          EDIT PESANAN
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

      <FormField label="Nama Pemesan" required>
        <input
          className={styles.inputField}
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Nama pelanggan..."
        />
      </FormField>

      <FormField label="Catatan / Teks Order">
        <input
          className={styles.inputField}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Catatan pesanan..."
        />
      </FormField>

      <MenuLineItemsEditor
        lines={lines}
        menus={menus}
        onChangeLines={setLines}
        ariaPrefix="order"
      />

      <div className={styles.rowLine}>
        <span>Total Tagihan Baru</span>
        <strong style={{ color: "#083d62" }}>{formatRp(previewTotal)}</strong>
      </div>

      {error && (
        <div style={{ fontSize: 12, fontWeight: 650, color: "#b91c1c" }}>{error}</div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <LiquidButton
          variant="glass"
          style={{ flex: 1, minHeight: 38, fontSize: 12.5 }}
          onClick={onCancel}
          disabled={saving}
        >
          Batal
        </LiquidButton>
        <LiquidButton
          variant="primary"
          style={{ flex: 2, minHeight: 38, fontSize: 12.5 }}
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? "Menyimpan..." : "Simpan Perubahan"}
        </LiquidButton>
      </div>
    </div>
  );
}

export function OrdersPanel({
  orders,
  menus,
  isParsing,
  onParseOrders,
  onUpdateOrder,
  onUpdateStatus,
  onLoadToPos,
  onDeleteOrder,
}: OrdersPanelProps) {
  const [orderText, setOrderText] = useState("");
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);

  const handleSubmit = async () => {
    const clean = orderText.trim();
    if (!clean) return;
    await onParseOrders(clean);
    setOrderText("");
  };

  return (
    <>
      <div className={styles.card} style={{ gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#08182e" }}>
          AI Catat Order dari Chat WhatsApp
        </div>
        <textarea
          rows={2}
          className={styles.inputField}
          placeholder="Misal: Bu Ratna pesen Bakpia Keju 5, Mas Dimas Gudeg Kendil 2"
          value={orderText}
          onChange={(e) => setOrderText(e.target.value)}
          aria-label="Teks pesanan WhatsApp"
        />
        <LiquidButton
          variant="primary"
          disabled={isParsing || !orderText.trim()}
          onClick={handleSubmit}
        >
          {isParsing ? "Memproses Order AI..." : "Parse & Simpan Order AI"}
        </LiquidButton>
      </div>

      {orders.length === 0 ? (
        <div className={styles.card}>
          <div style={{ fontSize: 13, color: "#52647c", textAlign: "center", padding: 12 }}>
            Belum ada pesanan masuk. Paste chat WhatsApp di atas untuk mencatat otomatis.
          </div>
        </div>
      ) : (
        orders.map((order) => {
          const st = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending;
          const isEditing = editingOrderId === order.id;

          return (
            <div key={order.id} className={styles.card} style={{ gap: 8 }}>
              {isEditing ? (
                <OrderEditor
                  order={order}
                  menus={menus}
                  onCancel={() => setEditingOrderId(null)}
                  onSave={async (payload) => {
                    await onUpdateOrder(order, payload);
                    setEditingOrderId(null);
                  }}
                />
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: "#08182e" }}>
                        {order.customerName}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#52647c" }}>
                        {order.time}
                        {order.rawText ? ` · "${order.rawText}"` : ""}
                      </div>
                    </div>
                    <span
                      className={styles.badge}
                      style={{
                        color: st.color,
                        background: st.bg,
                        border: "none",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {st.label}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {order.items.map((it) => (
                      <div key={`${order.id}-${it.productId}`} className={styles.rowLine}>
                        <span style={{ fontSize: 12.5 }}>
                          {it.productName} ×{it.qty}
                        </span>
                        <strong style={{ fontSize: 12.5 }}>{formatRp(it.subtotal)}</strong>
                      </div>
                    ))}
                    <div className={styles.rowLine}>
                      <span>Total Tagihan</span>
                      <strong style={{ color: "#083d62" }}>{formatRp(order.totalAmount)}</strong>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {order.status === "pending" && (
                      <LiquidButton
                        variant="glass"
                        style={{ minHeight: 34, padding: "6px 12px", fontSize: 12 }}
                        onClick={() => onUpdateStatus(order, "confirmed")}
                      >
                        Konfirmasi
                      </LiquidButton>
                    )}
                    {order.status !== "completed" && (
                      <LiquidButton
                        variant="primary"
                        style={{ minHeight: 34, padding: "6px 12px", fontSize: 12 }}
                        onClick={() => onUpdateStatus(order, "completed")}
                      >
                        Selesaikan
                      </LiquidButton>
                    )}
                    <LiquidButton
                      variant="glass"
                      style={{ minHeight: 34, padding: "6px 12px", fontSize: 12 }}
                      onClick={() => onLoadToPos(order)}
                    >
                      Bayar di Kasir
                    </LiquidButton>
                    <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
                      <button
                        type="button"
                        className={styles.smallIconBtn}
                        aria-label={`Edit order ${order.customerName}`}
                        onClick={() => setEditingOrderId(order.id)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className={styles.smallIconBtn}
                        style={{ color: "#b91c1c" }}
                        aria-label={`Hapus order ${order.customerName}`}
                        onClick={() => onDeleteOrder(order)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })
      )}
    </>
  );
}
