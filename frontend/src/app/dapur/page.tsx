"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchInput, SegmentedControl } from "@/components/atoms";
import { MasterIngredientCard, RecipeCard } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent } from "@/types/pawonai";

export default function DapurPage() {
  const router = useRouter();
  const {
    dapurView,
    setDapurView,
    marginFilter,
    setMarginFilter,
    profile,
    menus,
    categories,
    masterIngredients,
    setMasterIngredients,
    units,
    addUnit,
    showToast,
    requestConfirm,
  } = usePawonai();
  const [menuSearch, setMenuSearch] = useState("");

  const filteredMenus = menus.filter((m) => {
    const margin = calcMarginPercent(m.hpp, m.sellPrice);
    if (marginFilter === "safe" && margin < profile.targetMargin) return false;
    if (marginFilter === "warn" && margin >= profile.targetMargin) return false;
    if (menuSearch.trim() && !m.name.toLowerCase().includes(menuSearch.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <AppPageTemplate animDeps={[dapurView, marginFilter]}>
      <div data-gsap-item>
        <SegmentedControl
          ariaLabel="Mode Data Dapur"
          fullWidth
          value={dapurView}
          onChange={setDapurView}
          options={[
            { id: "menu", label: "Menu & HPP" },
            { id: "master", label: "Data Master Bahan" },
          ]}
        />
      </div>

      {dapurView === "menu" ? (
        <>
          <div data-gsap-item>
            <SearchInput
              placeholder="Cari menu atau resep..."
              value={menuSearch}
              onChange={setMenuSearch}
            />
          </div>
          <div data-gsap-item className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>Daftar Menu ({filteredMenus.length})</span>
            <button
              type="button"
              onClick={() => router.push("/kategori")}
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
              Kelola Kategori ({categories.length})
            </button>
          </div>
          <div data-gsap-item>
            <SegmentedControl
              ariaLabel="Filter margin"
              fullWidth
              value={marginFilter}
              onChange={setMarginFilter}
              options={[
                { id: "all", label: "Semua" },
                { id: "safe", label: "Aman" },
                { id: "warn", label: "Cek" },
              ]}
            />
          </div>

          {filteredMenus.length > 0 ? (
            filteredMenus.map((m) => (
              <RecipeCard
                key={m.id}
                menu={m}
                onInspect={(target) => router.push(`/menu/${target.id}`)}
                onEdit={(target) => router.push(`/menu/${target.id}/edit`)}
              />
            ))
          ) : (
            <div className={styles.card}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: "#52647c", textAlign: "center", padding: "8px 0" }}>
                Tidak ada menu yang cocok dengan pencarian atau filter.
              </div>
            </div>
          )}
        </>
      ) : (
        <MasterIngredientCard
          ingredients={masterIngredients}
          units={units}
          onAddUnit={addUnit}
          onSaveIngredient={(saved) => {
            setMasterIngredients((prev) => {
              const exists = prev.some((i) => i.id === saved.id);
              return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev];
            });
            showToast(`Bahan ${saved.name} tersimpan`);
          }}
          onDeleteIngredient={(id) =>
            requestConfirm("Hapus Bahan Baku?", "Bahan baku akan dihapus dari data master.", "Hapus", () => {
              setMasterIngredients((prev) => prev.filter((ing) => ing.id !== id));
              showToast("Bahan baku dihapus");
            })
          }
        />
      )}
    </AppPageTemplate>
  );
}
