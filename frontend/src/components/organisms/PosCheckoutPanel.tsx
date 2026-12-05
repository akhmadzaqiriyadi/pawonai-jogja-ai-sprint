"use client";

import { useMemo, useState } from "react";
import {
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  FormField,
  LiquidButton,
  SearchInput,
  TrashIcon,
} from "@/components/atoms";
import { MenuLineItemsEditor, type EditableMenuLine } from "@/components/molecules";
import { usePosSuggest } from "@/hooks";
import { triggerSpringPress } from "@/lib/animations";
import { buildSaleReceiptText } from "@/lib/pawonHelpers";
import { getFirstZodError, saleEditSchema } from "@/lib/validation";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, formatRp, type MenuItem, type SaleRecord } from "@/types/pawonai";

interface PosCheckoutPanelProps {
  menus: MenuItem[];
  sales: SaleRecord[];
  storeName?: string;
  storeLocation?: string;
  qtyMap: Record<string, number>;
  note: string;
  onAdjustQty: (menuId: string, delta: number) => void;
  onNoteChange: (val: string) => void;
  onSaveSale: () => void;
  onAddUpsell: (menu: MenuItem) => void;
  onUpdateSale: (
    sale: SaleRecord,
    payload: { items: { productId: string; qty: number }[]; note: string }
  ) => Promise<void>;
  onDeleteSale: (sale: SaleRecord) => void;
  onToast?: (msg: string) => void;
}

interface SaleEditorProps {
  sale: SaleRecord;
  menus: MenuItem[];
  onCancel: () => void;
  onSave: (payload: { items: { productId: string; qty: number }[]; note: string }) => Promise<void>;
}

function SaleEditor({ sale, menus, onCancel, onSave }: SaleEditorProps) {
  const [note, setNote] = useState(sale.note ?? "");
  const [lines, setLines] = useState<EditableMenuLine[]>(() =>
    sale.items.map((it) => ({
      productId: it.menuId,
      productName: it.menuName,
      unitPrice: it.sellPrice,
      qty: it.qty,
    }))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const menuMap = useMemo(() => new Map(menus.map((m) => [m.id, m])), [menus]);
  const previewRevenue = lines.reduce(
    (acc, l) => acc + Math.round(l.unitPrice * l.qty),
    0
  );
  const previewHpp = lines.reduce((acc, l) => {
    const hpp = menuMap.get(l.productId)?.hpp ?? 0;
    return acc + Math.round(hpp * l.qty);
  }, 0);

  const handleSave = async () => {
    const parsed = saleEditSchema.safeParse({
      note,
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
        note: parsed.data.note ?? "",
        items: parsed.data.items,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: "10px 0",
        borderBottom: "1px dashed rgba(8, 61, 98, 0.12)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "#0369a1" }}>
          KOREKSI TRANSAKSI KASIR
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

      <MenuLineItemsEditor
        lines={lines}
        menus={menus}
        onChangeLines={setLines}
        ariaPrefix="jualan"
      />

      <FormField label="Catatan Transaksi">
        <input
          className={styles.inputField}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Catatan (opsional)..."
        />
      </FormField>

      <div className={styles.rowLine}>
        <span>Omzet / Laba Baru</span>
        <strong style={{ color: "#15803d" }}>
          {formatRp(previewRevenue)} (Laba {formatRp(previewRevenue - previewHpp)})
        </strong>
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
          {saving ? "Menyimpan..." : "Simpan Koreksi & Sesuaikan Stok"}
        </LiquidButton>
      </div>
    </div>
  );
}

export function PosCheckoutPanel({
  menus,
  sales,
  storeName = "PawonAI Warung",
  storeLocation = "",
  qtyMap,
  note,
  onAdjustQty,
  onNoteChange,
  onSaveSale,
  onAddUpsell,
  onUpdateSale,
  onDeleteSale,
  onToast,
}: PosCheckoutPanelProps) {
  const [search, setSearch] = useState("");
  const [showProfit, setShowProfit] = useState(true);
  const [showAllSales, setShowAllSales] = useState(false);
  const [salesSearch, setSalesSearch] = useState("");
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [receiptSaleId, setReceiptSaleId] = useState<string | null>(null);

  const filteredMenus = useMemo(
    () =>
      menus.filter(
        (m) =>
          !search.trim() ||
          `${m.name} ${m.category}`.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [menus, search]
  );

  const selectedLines = useMemo(
    () =>
      menus
        .map((m) => ({ menu: m, qty: qtyMap[m.id] || 0 }))
        .filter((x) => x.qty > 0),
    [menus, qtyMap]
  );

  const totalRevenue = selectedLines.reduce(
    (acc, x) => acc + x.menu.sellPrice * x.qty,
    0
  );
  const totalHpp = selectedLines.reduce((acc, x) => acc + x.menu.hpp * x.qty, 0);
  const totalProfit = totalRevenue - totalHpp;
  const totalPortions = selectedLines.reduce((acc, x) => acc + x.qty, 0);

  const hasSession = usePawonUiStore((s) => s.hasSession);
  const cartSuggestInput = useMemo(
    () =>
      selectedLines.map((x) => ({
        productId: x.menu.id,
        productName: x.menu.name,
        qty: x.qty,
      })),
    [selectedLines]
  );
  const posSuggest = usePosSuggest(hasSession, cartSuggestInput, note);

  const upsellSuggestion = (() => {
    if (selectedLines.length === 0) return null;
    const selectedIds = new Set(selectedLines.map((x) => x.menu.id));
    for (const s of posSuggest.suggestions) {
      const matched = menus.find((m) => m.id === s.productId);
      if (matched && !selectedIds.has(matched.id)) {
        return {
          menu: matched,
          bundleTag: s.bundleTag,
          reason: s.reason,
          pitchScript: s.pitchScript,
          marginPct: Math.round(s.marginPct),
        };
      }
    }
    const candidates = menus
      .filter((m) => !selectedIds.has(m.id))
      .sort((a, b) => calcMarginPercent(b.hpp, b.sellPrice) - calcMarginPercent(a.hpp, a.sellPrice));
    const fallback = candidates[0];
    if (!fallback) return null;
    return {
      menu: fallback,
      bundleTag: "SARAN AI",
      reason: `Margin ${calcMarginPercent(fallback.hpp, fallback.sellPrice)}% · Untung +${formatRp(fallback.sellPrice - fallback.hpp)}/porsi`,
      pitchScript: null as string | null,
      marginPct: calcMarginPercent(fallback.hpp, fallback.sellPrice),
    };
  })();

  const filteredSales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((s) =>
      `${s.note ?? ""} ${s.source} ${s.items.map((i) => i.menuName).join(" ")}`
        .toLowerCase()
        .includes(q)
    );
  }, [sales, salesSearch]);

  const visibleSales = showAllSales ? filteredSales : filteredSales.slice(0, 5);

  return (
    <>
      <SearchInput
        placeholder="Cari menu yang terjual..."
        value={search}
        onChange={setSearch}
      />

      <div className={styles.card}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#08182e" }}>
          Tap Menu Terjual (Otomatis Hitung Laba & Potong Stok)
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filteredMenus.map((m) => {
            const qty = qtyMap[m.id] || 0;
            const margin = calcMarginPercent(m.hpp, m.sellPrice);
            return (
              <div
                key={m.id}
                className={styles.checkRowBtn}
                style={{
                  cursor: "default",
                  borderColor: qty > 0 ? "rgba(14, 165, 233, 0.45)" : undefined,
                  background: qty > 0 ? "rgba(14, 165, 233, 0.08)" : undefined,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#08182e" }}>
                    {m.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#52647c" }}>
                    Jual {formatRp(m.sellPrice)} · HPP {formatRp(m.hpp)} · Margin {margin}%
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className={styles.smallIconBtn}
                    aria-label={`Kurangi ${m.name}`}
                    onClick={(e) => {
                      triggerSpringPress(e.currentTarget, 0.92);
                      onAdjustQty(m.id, -1);
                    }}
                    disabled={qty === 0}
                  >
                    −
                  </button>
                  <span
                    style={{
                      minWidth: 22,
                      textAlign: "center",
                      fontSize: 14,
                      fontWeight: 700,
                      color: qty > 0 ? "#0369a1" : "#64748b",
                    }}
                  >
                    {qty}
                  </span>
                  <button
                    type="button"
                    className={styles.smallIconBtn}
                    aria-label={`Tambah ${m.name}`}
                    style={{
                      background: "rgba(14, 165, 233, 0.16)",
                      color: "#0369a1",
                    }}
                    onClick={(e) => {
                      triggerSpringPress(e.currentTarget, 0.92);
                      onAdjustQty(m.id, 1);
                    }}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {upsellSuggestion && (
        <div
          className={styles.card}
          style={{
            background: "rgba(254, 246, 216, 0.72)",
            borderColor: "rgba(245, 183, 0, 0.45)",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 750, color: "#9a6700", textTransform: "uppercase" }}>
                Saran AI · {upsellSuggestion.bundleTag}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#08182e", marginTop: 2 }}>
                Tawarkan {upsellSuggestion.menu.name} ({formatRp(upsellSuggestion.menu.sellPrice)})
              </div>
              <div style={{ fontSize: 11.5, color: "#785000" }}>
                {upsellSuggestion.reason}
              </div>
              {upsellSuggestion.pitchScript && (
                <div style={{ fontSize: 11, color: "#92400e", fontStyle: "italic", marginTop: 3 }}>
                  {upsellSuggestion.pitchScript}
                </div>
              )}
            </div>
            <LiquidButton
              variant="primary"
              style={{ minHeight: 36, padding: "8px 12px", fontSize: 12, flexShrink: 0 }}
              onClick={() => onAddUpsell(upsellSuggestion.menu)}
            >
              +1 Tambah
            </LiquidButton>
          </div>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.rowLine}>
          <span>Total Porsi</span>
          <strong>{totalPortions} porsi</strong>
        </div>
        <div className={styles.rowLine}>
          <span>Omzet Penjualan</span>
          <strong>{formatRp(totalRevenue)}</strong>
        </div>
        <div className={styles.rowLine}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span>Estimasi Profit Bersih</span>
            <button
              type="button"
              onClick={() => setShowProfit((prev) => !prev)}
              aria-label={showProfit ? "Sembunyikan profit bersih" : "Tampilkan profit bersih"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 24,
                height: 24,
                borderRadius: 999,
                border: "1px solid rgba(8, 61, 98, 0.14)",
                background: "rgba(255, 255, 255, 0.7)",
                color: "#52647c",
                cursor: "pointer",
                padding: 0,
              }}
            >
              {showProfit ? <EyeIcon size={13} /> : <EyeOffIcon size={13} />}
            </button>
          </span>
          <strong style={{ color: showProfit ? "#15803d" : "#64748b" }}>
            {showProfit ? `+${formatRp(totalProfit)}` : "Rp ••••••"}
          </strong>
        </div>
        <input
          className={styles.inputField}
          placeholder="Catatan singkat (opsional, misal: Pesanan GoFood / Pak RT)"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
        />
        <LiquidButton
          variant="primary"
          disabled={totalPortions === 0}
          onClick={onSaveSale}
        >
          Simpan Jualan & Potong Stok ({totalPortions} porsi)
        </LiquidButton>
      </div>

      {sales.length > 0 && (
        <div className={styles.card} style={{ gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#08182e" }}>
              Riwayat Penjualan ({sales.length})
            </div>
            {sales.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllSales((prev) => !prev)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#0369a1",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                {showAllSales ? "Ringkas (5 Terbaru)" : `Lihat Semua (${sales.length})`}
              </button>
            )}
          </div>

          {(showAllSales || sales.length > 5) && (
            <SearchInput
              placeholder="Cari transaksi kasir atau catatan..."
              value={salesSearch}
              onChange={setSalesSearch}
            />
          )}

          {visibleSales.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#52647c", textAlign: "center", padding: 8 }}>
              Transaksi tidak ditemukan.
            </div>
          ) : (
            visibleSales.map((s) =>
              editingSaleId === s.id ? (
                <SaleEditor
                  key={s.id}
                  sale={s}
                  menus={menus}
                  onCancel={() => setEditingSaleId(null)}
                  onSave={async (payload) => {
                    await onUpdateSale(s, payload);
                    setEditingSaleId(null);
                  }}
                />
              ) : (
                <div key={s.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div
                    className={styles.rowLine}
                    style={{ alignItems: "flex-start", gap: 12 }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 650,
                          color: "#08182e",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {s.items.map((i) => `${i.menuName} ×${i.qty}`).join(", ")}
                      </div>
                      <div style={{ fontSize: 11, color: "#52647c", marginTop: 2 }}>
                        {s.source === "ai-chat" ? "Via PawonAI Chat" : "Via Quick POS"} · {s.time}
                        {s.note ? ` · ${s.note}` : ""}
                      </div>
                      <div style={{ fontSize: 11, color: "#15803d", marginTop: 2 }}>
                        Laba {showProfit ? formatRp(s.totalProfit) : "Rp ••••"}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <strong
                        style={{
                          color: "#15803d",
                          fontSize: 13,
                          whiteSpace: "nowrap",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        +{formatRp(s.totalRevenue)}
                      </strong>
                      <button
                        type="button"
                        className={styles.badge}
                        style={{
                          cursor: "pointer",
                          border: "1px solid rgba(8, 61, 98, 0.16)",
                          background:
                            receiptSaleId === s.id
                              ? "rgba(8, 61, 98, 0.12)"
                              : "rgba(255, 255, 255, 0.8)",
                          color: "#083d62",
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                        aria-label={`Struk transaksi ${s.note || s.id}`}
                        onClick={() =>
                          setReceiptSaleId((prev) => (prev === s.id ? null : s.id))
                        }
                      >
                        Struk
                      </button>
                      <button
                        type="button"
                        className={styles.smallIconBtn}
                        aria-label={`Edit transaksi ${s.note || s.id}`}
                        onClick={() => setEditingSaleId(s.id)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className={styles.smallIconBtn}
                        style={{ color: "#b91c1c" }}
                        aria-label={`Hapus transaksi ${s.note || s.id}`}
                        onClick={() => onDeleteSale(s)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                  {receiptSaleId === s.id && (
                    <div
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        background: "rgba(255, 255, 255, 0.72)",
                        border: "1px dashed rgba(8, 61, 98, 0.25)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <pre
                        style={{
                          margin: 0,
                          fontSize: 11.5,
                          lineHeight: 1.45,
                          fontFamily: "var(--font-geist-mono), monospace",
                          color: "#08182e",
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {buildSaleReceiptText(s, { name: storeName, location: storeLocation })}
                      </pre>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <LiquidButton
                          variant="glass"
                          style={{ flex: 1, minHeight: 34, fontSize: 11.5, padding: "6px 10px" }}
                          onClick={() => {
                            const txt = buildSaleReceiptText(s, {
                              name: storeName,
                              location: storeLocation,
                            });
                            if (typeof navigator !== "undefined" && navigator.clipboard) {
                              void navigator.clipboard.writeText(txt).then(() => {
                                onToast?.("Struk berhasil disalin");
                              });
                            }
                          }}
                        >
                          Salin Struk
                        </LiquidButton>
                        <LiquidButton
                          variant="primary"
                          style={{ flex: 1, minHeight: 34, fontSize: 11.5, padding: "6px 10px" }}
                          onClick={() => {
                            const txt = buildSaleReceiptText(s, {
                              name: storeName,
                              location: storeLocation,
                            });
                            if (typeof window !== "undefined") {
                              window.open(
                                `https://wa.me/?text=${encodeURIComponent(txt)}`,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }
                          }}
                        >
                          Kirim WA
                        </LiquidButton>
                        <LiquidButton
                          variant="glass"
                          style={{ minHeight: 34, fontSize: 11.5, padding: "6px 10px" }}
                          onClick={() => {
                            if (typeof window !== "undefined") window.print();
                          }}
                        >
                          Cetak
                        </LiquidButton>
                      </div>
                    </div>
                  )}
                </div>
              )
            )
          )}
        </div>
      )}
    </>
  );
}
