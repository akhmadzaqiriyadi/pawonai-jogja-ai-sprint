"use client";

import { useMemo, useState } from "react";
import { EditIcon, LiquidButton, LiquidSelect, RotateCcwIcon, TrashIcon } from "@/components/atoms";
import { triggerSpringPress } from "@/lib/animations";
import styles from "@/styles/pawonai.module.css";
import { formatRp, type ShoppingItem, type SupplierItem } from "@/types/pawonai";

type WaTone = "santai" | "jawa" | "formal";

interface ShoppingListCardProps {
  items: ShoppingItem[];
  suppliers?: SupplierItem[];
  storeName?: string;
  ownerName?: string;
  onToggle: (id: string) => void;
  onEdit: (item: ShoppingItem) => void;
  onDelete: (id: string) => void;
  onSendWa: (text: string, count: number, supplierName?: string) => void;
  onCopyWa?: (text: string, count: number) => void;
  onShareWa?: (text: string, count: number) => void;
}

const normalizeWaNumber = (phone?: string): string => {
  if (!phone) return "";
  return phone.replace(/[^0-9]/g, "").replace(/^0/, "62");
};

const TONE_OPTIONS: { id: WaTone; label: string }[] = [
  { id: "santai", label: "Santai" },
  { id: "jawa", label: "Jawa Halus" },
  { id: "formal", label: "Formal" },
];

const SCHEDULE_OPTIONS = [
  { value: "besok pagi", label: "Besok Pagi" },
  { value: "hari ini", label: "Hari Ini" },
  { value: "minggu ini", label: "Minggu Ini" },
];

export function ShoppingListCard({
  items,
  suppliers = [],
  storeName = "Dapur UMKM",
  ownerName,
  onToggle,
  onEdit,
  onDelete,
  onSendWa,
  onCopyWa,
  onShareWa,
}: ShoppingListCardProps) {
  const [selectedSupplier, setSelectedSupplier] = useState<string>("ALL");
  const [tone, setTone] = useState<WaTone>("santai");
  const [schedule, setSchedule] = useState<string>("besok pagi");
  const [customDraft, setCustomDraft] = useState<string | null>(null);

  const selectedItems = useMemo(() => items.filter((i) => i.checked), [items]);

  const supplierOptions = useMemo(() => {
    const names = new Set<string>();
    selectedItems.forEach((i) => {
      if (i.supplier) names.add(i.supplier);
    });
    suppliers.forEach((s) => {
      if (s.name) names.add(s.name);
    });
    return [
      { value: "ALL", label: "Semua Supplier (Gabungan)" },
      ...Array.from(names).map((name) => ({ value: name, label: name })),
    ];
  }, [selectedItems, suppliers]);

  const targetItems = useMemo(() => {
    if (selectedSupplier === "ALL") return selectedItems;
    const bySupplier = selectedItems.filter(
      (i) => i.supplier.toLowerCase() === selectedSupplier.toLowerCase()
    );
    return bySupplier.length > 0 ? bySupplier : selectedItems;
  }, [selectedItems, selectedSupplier]);

  const targetSupplierObj = useMemo(
    () =>
      selectedSupplier === "ALL"
        ? undefined
        : suppliers.find((s) => s.name.toLowerCase() === selectedSupplier.toLowerCase()),
    [selectedSupplier, suppliers]
  );

  const estimatedTotal = useMemo(
    () => targetItems.reduce((acc, i) => acc + i.estimatedCost, 0),
    [targetItems]
  );

  const generatedDraft = useMemo(() => {
    if (targetItems.length === 0) return "";
    const sapaanSupplier =
      selectedSupplier === "ALL" ? "Pak/Bu" : selectedSupplier;
    const sender = ownerName ? `${storeName} (${ownerName})` : storeName;
    const itemLines = targetItems
      .map(
        (i, idx) =>
          `${idx + 1}. *${i.name}* — ${i.qty} (~${formatRp(i.estimatedCost)})`
      )
      .join("\n");

    if (tone === "jawa") {
      return (
        `Nuwun sewu ${sapaanSupplier}, kula saking *${sender}* badhe pesen blanja kagem *${schedule}*:\n\n` +
        `${itemLines}\n\n` +
        `Estimasi total: *${formatRp(estimatedTotal)}*\n` +
        `Menawi wonten perubahan regi utawi stok kosong, nyuwun info nggih. Matur nuwun 🙏`
      );
    }

    if (tone === "formal") {
      return (
        `Yth. ${sapaanSupplier},\n` +
        `Berikut rincian pesanan bahan baku dari *${sender}* untuk pengiriman *${schedule}*:\n\n` +
        `${itemLines}\n\n` +
        `Total Estimasi: *${formatRp(estimatedTotal)}*\n` +
        `Mohon konfirmasi ketersediaan dan total tagihannya. Terima kasih.`
      );
    }

    return (
      `Halo ${sapaanSupplier}, dari *${sender}* mau pesan belanja untuk *${schedule}*:\n\n` +
      `${itemLines}\n\n` +
      `Estimasi total: *${formatRp(estimatedTotal)}*\n` +
      `Tolong kabari kalau ada yang kosong atau harga berubah ya. Makasih 🙏`
    );
  }, [targetItems, selectedSupplier, storeName, ownerName, schedule, estimatedTotal, tone]);

  const activeDraft = customDraft ?? generatedDraft;

  const copyToClipboard = async (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  const handleCopy = async () => {
    await copyToClipboard(activeDraft);
    if (onCopyWa) {
      onCopyWa(activeDraft, targetItems.length);
    } else {
      onSendWa(activeDraft, targetItems.length, selectedSupplier === "ALL" ? undefined : selectedSupplier);
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Pesanan Belanja ${storeName}`,
          text: activeDraft,
        });
        onShareWa?.(activeDraft, targetItems.length);
        return;
      } catch {
        // User cancelled or share failed; fallback to clipboard below
      }
    }
    await handleCopy();
  };

  const handleOpenWa = async () => {
    await copyToClipboard(activeDraft);
    const waNumber = normalizeWaNumber(targetSupplierObj?.phone);
    const encoded = encodeURIComponent(activeDraft);
    const url = waNumber
      ? `https://wa.me/${waNumber}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    onSendWa(
      activeDraft,
      targetItems.length,
      selectedSupplier === "ALL" ? undefined : selectedSupplier
    );
  };

  return (
    <div data-gsap-item className={styles.card}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.length === 0 && (
          <div style={{ fontSize: 13, fontWeight: 600, color: "#52647c", textAlign: "center", padding: "8px 0" }}>
            Daftar belanja kosong atau tidak ditemukan.
          </div>
        )}
        {items.map((item) => (
          <div key={item.id} className={styles.checkRowBtn} style={{ cursor: "default" }}>
            <button
              type="button"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                background: "transparent",
                border: "none",
                padding: 0,
                flex: 1,
                textAlign: "left",
                cursor: "pointer",
              }}
              onClick={(e) => {
                triggerSpringPress(e.currentTarget, 0.97);
                onToggle(item.id);
              }}
            >
              <span className={`${styles.checkBox} ${item.checked ? styles.checkBoxChecked : ""}`}>
                {item.checked && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </span>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 650, color: "#08182e" }}>{item.name}</div>
                <div style={{ fontSize: 11, color: "#52647c" }}>
                  {item.supplier} · {item.qty} · ~{formatRp(item.estimatedCost)}
                </div>
              </div>
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className={styles.smallIconBtn}
                aria-label={`Edit ${item.name}`}
                onClick={() => onEdit(item)}
              >
                <EditIcon />
              </button>
              <button
                type="button"
                className={styles.smallIconBtn}
                style={{ color: "#b91c1c" }}
                aria-label={`Hapus ${item.name}`}
                onClick={() => onDelete(item.id)}
              >
                <TrashIcon />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className={styles.rowLine}>
        <span>Estimasi Belanja ({targetItems.length} item)</span>
        <strong>{formatRp(estimatedTotal)}</strong>
      </div>

      {selectedItems.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            paddingTop: 10,
            borderTop: "1px dashed rgba(15, 23, 42, 0.12)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#08182e" }}>
              Draft Pesan WhatsApp
            </span>
            {customDraft !== null && (
              <button
                type="button"
                onClick={() => setCustomDraft(null)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 650,
                  color: "#0284c7",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <RotateCcwIcon size={11} />
                <span>Reset Template</span>
              </button>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.25fr 0.9fr", gap: 8 }}>
            <LiquidSelect
              value={selectedSupplier}
              onChange={(val) => {
                setSelectedSupplier(val);
                setCustomDraft(null);
              }}
              options={supplierOptions}
              ariaLabel="Pilih supplier tujuan WA"
            />
            <LiquidSelect
              value={schedule}
              onChange={(val) => {
                setSchedule(val);
                setCustomDraft(null);
              }}
              options={SCHEDULE_OPTIONS}
              ariaLabel="Pilih jadwal kirim"
            />
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {TONE_OPTIONS.map((t) => {
              const active = tone === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTone(t.id);
                    setCustomDraft(null);
                  }}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 650,
                    padding: "5px 10px",
                    borderRadius: 999,
                    border: active
                      ? "1px solid rgba(14, 165, 233, 0.55)"
                      : "1px solid rgba(15, 23, 42, 0.1)",
                    background: active
                      ? "rgba(14, 165, 233, 0.14)"
                      : "rgba(255, 255, 255, 0.55)",
                    color: active ? "#0369a1" : "#334155",
                    cursor: "pointer",
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <textarea
            className={styles.inputField}
            rows={6}
            value={activeDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            aria-label="Preview dan edit pesan WhatsApp"
            style={{
              resize: "vertical",
              fontSize: 12.5,
              lineHeight: 1.45,
              fontFamily: "inherit",
            }}
          />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <LiquidButton variant="glass" onClick={handleCopy}>
              <span>Salin Pesan</span>
            </LiquidButton>
            <LiquidButton variant="glass" onClick={handleShare}>
              <span>Bagikan</span>
            </LiquidButton>
          </div>
        </div>
      )}

      <LiquidButton variant="primary" disabled={selectedItems.length === 0} onClick={handleOpenWa}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 2L11 13" />
          <path d="M22 2l-7 20-4-9-9-4 20-7Z" />
        </svg>
        <span>
          {targetSupplierObj
            ? `Kirim ke WA ${targetSupplierObj.name}`
            : `Kirim ${targetItems.length} Item ke WhatsApp`}
        </span>
      </LiquidButton>
    </div>
  );
}
