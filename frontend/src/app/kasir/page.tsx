"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/atoms";
import { SubScreenHeader } from "@/components/molecules";
import { OrdersPanel, PosCheckoutPanel } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import { formatRp } from "@/types/pawonai";

export default function KasirPage() {
  const router = useRouter();
  const viewMode = usePawonUiStore((s) => s.kasirView);
  const setViewMode = usePawonUiStore((s) => s.setKasirView);

  const {
    profile,
    menus,
    sales,
    setSales,
    recordSale,
    updateSale,
    orders,
    parseOrdersFromAi,
    updateOrder,
    updateOrderStatus,
    deleteOrder,
    showToast,
    requestConfirm,
  } = usePawonai();

  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [parsingOrders, setParsingOrders] = useState(false);

  const adjustQty = (menuId: string, delta: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [menuId]: Math.max(0, (prev[menuId] || 0) + delta),
    }));
  };

  const handleSaveSale = () => {
    const lines = menus
      .map((m) => ({ menuId: m.id, qty: qtyMap[m.id] || 0 }))
      .filter((x) => x.qty > 0);
    const sale = recordSale(lines, "pos", note.trim() || undefined);
    if (!sale) return;
    setQtyMap({});
    setNote("");
    showToast(
      `Jualan tersimpan (+${formatRp(sale.totalRevenue)}) · Stok bahan terpotong otomatis`
    );
  };

  return (
    <AppPageTemplate hideChrome>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <SubScreenHeader
          title="Kasir & Pesanan"
          onBack={() =>
            typeof window !== "undefined" && window.history.length > 1
              ? router.back()
              : router.push("/")
          }
        />

        <SegmentedControl
          ariaLabel="Mode Kasir dan Pesanan"
          fullWidth
          value={viewMode}
          onChange={setViewMode}
          options={[
            { id: "pos", label: "Catat Jualan" },
            { id: "orders", label: `Pesanan Masuk (${orders.length})` },
          ]}
        />

        {viewMode === "orders" ? (
          <OrdersPanel
            orders={orders}
            menus={menus}
            isParsing={parsingOrders}
            onParseOrders={async (rawText) => {
              setParsingOrders(true);
              try {
                const res = await parseOrdersFromAi(rawText);
                showToast(
                  res.parsedOrders.length > 0
                    ? `${res.parsedOrders.length} pesanan berhasil dicatat dari teks WA`
                    : "Tidak ada menu yang cocok ditemukan"
                );
              } catch (err) {
                showToast(err instanceof Error ? err.message : "Gagal memproses pesanan AI");
              } finally {
                setParsingOrders(false);
              }
            }}
            onUpdateOrder={(order, payload) =>
              updateOrder(order.id, payload).then(() =>
                showToast(`Pesanan ${payload.customerName} diperbarui`)
              )
            }
            onUpdateStatus={(order, status) =>
              void updateOrderStatus(order.id, status).then(() =>
                showToast(
                  `Order ${order.customerName} ${status === "confirmed" ? "dikonfirmasi" : "selesai"}`
                )
              )
            }
            onLoadToPos={(order) => {
              const nextMap: Record<string, number> = {};
              order.items.forEach((it) => {
                nextMap[it.productId] = (nextMap[it.productId] || 0) + it.qty;
              });
              setQtyMap(nextMap);
              setNote(`Order: ${order.customerName}`);
              setViewMode("pos");
              showToast(`Item pesanan ${order.customerName} dimuat ke Kasir`);
            }}
            onDeleteOrder={(order) =>
              requestConfirm(
                "Hapus Pesanan?",
                `Pesanan ${order.customerName} (${formatRp(order.totalAmount)}) akan dihapus.`,
                "Hapus",
                () =>
                  void deleteOrder(order.id).then(() =>
                    showToast(`Order ${order.customerName} dihapus`)
                  )
              )
            }
          />
        ) : (
          <PosCheckoutPanel
            menus={menus}
            sales={sales}
            storeName={profile.name}
            storeLocation={profile.location}
            qtyMap={qtyMap}
            onToast={showToast}
            note={note}
            onAdjustQty={adjustQty}
            onNoteChange={setNote}
            onSaveSale={handleSaveSale}
            onAddUpsell={(menu) => {
              adjustQty(menu.id, 1);
              showToast(`${menu.name} ditambahkan ke pesanan`);
            }}
            onUpdateSale={(sale, payload) =>
              updateSale(sale.id, payload).then(() =>
                showToast("Transaksi dikoreksi · Stok bahan disesuaikan")
              )
            }
            onDeleteSale={(sale) =>
              requestConfirm(
                "Hapus Transaksi Kasir?",
                `Transaksi senilai ${formatRp(sale.totalRevenue)} akan dihapus dari riwayat.`,
                "Hapus",
                () => {
                  setSales((prev) => prev.filter((item) => item.id !== sale.id));
                  showToast("Transaksi kasir dihapus");
                }
              )
            }
          />
        )}
      </div>
    </AppPageTemplate>
  );
}
