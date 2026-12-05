"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SearchInput, SegmentedControl } from "@/components/atoms";
import {
  PurchaseHistoryPanel,
  ShoppingFormCard,
  ShoppingListCard,
} from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import styles from "@/styles/pawonai.module.css";

export default function BelanjaPage() {
  const router = useRouter();
  const viewMode = usePawonUiStore((s) => s.belanjaView);
  const setViewMode = usePawonUiStore((s) => s.setBelanjaView);

  const {
    shopping,
    setShopping,
    purchases,
    masterIngredients,
    updatePurchase,
    deletePurchase,
    suppliers,
    profile,
    units,
    addUnit,
    showToast,
    requestConfirm,
  } = usePawonai();
  const [shopSearch, setShopSearch] = useState("");
  const [editingShoppingId, setEditingShoppingId] = useState<string | null>(null);
  const shopFormRef = useRef<HTMLDivElement>(null);
  const editingShopping = shopping.find((s) => s.id === editingShoppingId) ?? null;

  const filteredShopping = shopping.filter(
    (item) =>
      !shopSearch.trim() ||
      `${item.name} ${item.supplier}`.toLowerCase().includes(shopSearch.trim().toLowerCase())
  );

  const filteredPurchases = purchases.filter(
    (p) =>
      !shopSearch.trim() ||
      `${p.rawTranscript} ${p.items.map((i) => i.ingredientName).join(" ")}`
        .toLowerCase()
        .includes(shopSearch.trim().toLowerCase())
  );

  return (
    <AppPageTemplate>
      <div data-gsap-item>
        <SegmentedControl
          ariaLabel="Mode Belanja"
          fullWidth
          value={viewMode}
          onChange={setViewMode}
          options={[
            { id: "list", label: `Daftar Belanja (${shopping.length})` },
            { id: "history", label: `Riwayat Nota (${purchases.length})` },
          ]}
        />
      </div>

      <div data-gsap-item>
        <SearchInput
          placeholder={
            viewMode === "list"
              ? "Cari item belanja atau supplier..."
              : "Cari riwayat nota atau bahan..."
          }
          value={shopSearch}
          onChange={setShopSearch}
        />
      </div>

      {viewMode === "history" ? (
        <PurchaseHistoryPanel
          purchases={filteredPurchases}
          ingredients={masterIngredients}
          onUpdate={(purchase, payload) =>
            updatePurchase(purchase.id, payload).then(() =>
              showToast("Nota belanja dikoreksi · Stok & harga bahan diperbarui")
            )
          }
          onDelete={(purchase) =>
            requestConfirm(
              "Hapus Riwayat Nota?",
              "Catatan pembelian bahan ini akan dihapus dari riwayat.",
              "Hapus",
              () =>
                void deletePurchase(purchase.id).then(() =>
                  showToast("Riwayat nota dihapus")
                )
            )
          }
        />
      ) : (
        <>
          <div data-gsap-item className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>Daftar Belanja Supplier</span>
            <button
              type="button"
              onClick={() => router.push("/supplier")}
              className={styles.badge}
              style={{
                cursor: "pointer",
                border: "1px solid rgba(8, 61, 98, 0.18)",
                background: "rgba(255, 255, 255, 0.85)",
                color: "#083d62",
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              Kelola Supplier ({suppliers.length})
            </button>
          </div>

          <div ref={shopFormRef}>
            <ShoppingFormCard
              key={editingShopping?.id ?? "new"}
              suppliers={suppliers}
              units={units}
              editingItem={editingShopping}
              onCancelEdit={() => setEditingShoppingId(null)}
              onAddUnit={addUnit}
              onManageSuppliers={() => router.push("/supplier")}
              onAddItem={(data) => {
                if (editingShopping) {
                  setShopping((prev) =>
                    prev.map((item) =>
                      item.id === editingShopping.id
                        ? {
                            ...item,
                            name: data.name,
                            qty: `${data.qtyAmount} ${data.unit}`,
                            estimatedCost: data.estimatedCost,
                            supplier: data.supplier,
                          }
                        : item
                    )
                  );
                  setEditingShoppingId(null);
                  showToast(`Item belanja "${data.name}" diperbarui`);
                  return;
                }
                setShopping((prev) => [
                  {
                    id: "shop-" + Date.now(),
                    name: data.name,
                    qty: `${data.qtyAmount} ${data.unit}`,
                    estimatedCost: data.estimatedCost,
                    supplier: data.supplier,
                    checked: true,
                  },
                  ...prev,
                ]);
                showToast(`Item ditambahkan ke daftar (${data.supplier})`);
              }}
            />
          </div>

          <ShoppingListCard
            items={filteredShopping}
            suppliers={suppliers}
            storeName={profile.name}
            ownerName={profile.owner}
            onToggle={(id) =>
              setShopping((prev) =>
                prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
              )
            }
            onEdit={(item) => {
              setEditingShoppingId(item.id);
              shopFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            onDelete={(id) =>
              requestConfirm("Hapus Item Belanja?", "Item akan dihapus dari daftar belanja.", "Hapus", () => {
                setShopping((prev) => prev.filter((item) => item.id !== id));
                if (editingShoppingId === id) setEditingShoppingId(null);
                showToast("Item belanja dihapus");
              })
            }
            onSendWa={(_, count, supName) =>
              showToast(
                supName
                  ? `Draft WA (${count} item) ke ${supName} tersalin`
                  : `Draft WA (${count} item) tersalin`
              )
            }
          />
        </>
      )}
    </AppPageTemplate>
  );
}
