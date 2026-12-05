import { describe, expect, it } from "bun:test";
import type { SaleRecord } from "@/types/pawonai";
import { getPawonWsUrl, mapNotification } from "./api";
import { buildSaleReceiptText, filterSalesByPeriod } from "./pawonHelpers";

const NOW_MS = Date.parse("2026-12-04T12:00:00.000Z");

const SAMPLE_SALES: SaleRecord[] = [
  {
    id: "sale-recent",
    items: [
      {
        menuId: "m1",
        menuName: "Bakpia Keju",
        qty: 2,
        sellPrice: 25000,
        hpp: 12000,
      },
    ],
    totalRevenue: 50000,
    totalHpp: 24000,
    totalProfit: 26000,
    note: "Bu Ratna",
    source: "pos",
    time: "Hari ini",
    createdAt: "2026-12-02T10:00:00.000Z", // 2 days ago
  },
  {
    id: "sale-month",
    items: [
      {
        menuId: "m2",
        menuName: "Es Teh",
        qty: 5,
        sellPrice: 4000,
        hpp: 1000,
      },
    ],
    totalRevenue: 20000,
    totalHpp: 5000,
    totalProfit: 15000,
    source: "ai-chat",
    time: "15 hari lalu",
    createdAt: "2026-11-18T10:00:00.000Z", // 16 days ago
  },
  {
    id: "sale-quarter",
    items: [
      {
        menuId: "m3",
        menuName: "Gudeg Kendil",
        qty: 1,
        sellPrice: 45000,
        hpp: 22000,
      },
    ],
    totalRevenue: 45000,
    totalHpp: 22000,
    totalProfit: 23000,
    source: "pos",
    time: "60 hari lalu",
    createdAt: "2026-10-05T10:00:00.000Z", // 60 days ago
  },
  {
    id: "sale-ancient",
    items: [
      {
        menuId: "m1",
        menuName: "Bakpia Keju",
        qty: 1,
        sellPrice: 25000,
        hpp: 12000,
      },
    ],
    totalRevenue: 25000,
    totalHpp: 12000,
    totalProfit: 13000,
    source: "pos",
    time: "120 hari lalu",
    createdAt: "2026-08-01T10:00:00.000Z", // >90 days ago
  },
];

describe("PawonAI Reports & Receipt Helpers", () => {
  it("filters sales accurately across 7d, 30d, 90d, and all windows", () => {
    expect(filterSalesByPeriod(SAMPLE_SALES, "7d", NOW_MS).map((s) => s.id)).toEqual([
      "sale-recent",
    ]);
    expect(filterSalesByPeriod(SAMPLE_SALES, "30d", NOW_MS).map((s) => s.id)).toEqual([
      "sale-recent",
      "sale-month",
    ]);
    expect(filterSalesByPeriod(SAMPLE_SALES, "90d", NOW_MS).map((s) => s.id)).toEqual([
      "sale-recent",
      "sale-month",
      "sale-quarter",
    ]);
    expect(filterSalesByPeriod(SAMPLE_SALES, "all", NOW_MS).length).toBe(4);
  });

  it("formats thermal/WhatsApp receipt with store profile, items, total, and note", () => {
    const receipt = buildSaleReceiptText(SAMPLE_SALES[0], {
      name: "Dapur Bu Sari",
      location: "Yogyakarta",
    });
    expect(receipt).toContain("*STRUK DAPUR BU SARI* (Yogyakarta)");
    expect(receipt).toContain("Bakpia Keju x2");
    expect(receipt).toContain("*TOTAL:");
    expect(receipt).toContain("Catatan: Bu Ratna");
  });

  it("maps backend notification DTO and computes default WebSocket URL cleanly", () => {
    const mapped = mapNotification({
      id: "notif-1",
      kind: "low_stock",
      title: "Stok Mentega Menipis",
      message: "Sisa 400 gram",
      severity: "warn",
      read: false,
      createdAt: new Date().toISOString(),
    });
    expect(mapped.id).toBe("notif-1");
    expect(mapped.kind).toBe("low_stock");
    expect(mapped.read).toBe(false);
    expect(getPawonWsUrl()).toContain("/api/v1/pawon/ws");
  });
});
