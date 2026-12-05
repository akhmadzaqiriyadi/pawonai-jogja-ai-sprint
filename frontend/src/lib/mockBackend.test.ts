import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  apiFetch,
  type BackendAuthSession,
  type BackendIngredient,
  type BackendNotification,
  type BackendOrder,
  type BackendParseOrdersResponse,
  type BackendProduct,
  type BackendPurchase,
  type BackendReminder,
  type BackendSale,
} from "./api";
import { resetDemoDatabase } from "./mockBackend";

describe("PawonAI Demo Mock Backend", () => {
  const prevMockFlag = process.env.NEXT_PUBLIC_USE_MOCK_API;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCK_API = "true";
    resetDemoDatabase();
  });

  afterEach(() => {
    if (prevMockFlag === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_API;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_API = prevMockFlag;
    }
  });

  it("authenticates default demo credentials, rejects bad PIN, and allows PIN updates", async () => {
    await expect(
      apiFetch<BackendAuthSession>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ phone: "081227009988", pin: "999999" }),
      })
    ).rejects.toThrow("PIN salah");

    const session = await apiFetch<BackendAuthSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone: "081227009988", pin: "123456" }),
    });
    expect(session.token).toBe("demo-token-pawonai");
    expect(session.storeProfile?.name).toBe("Dapur Bu Sari");

    await apiFetch("/auth/me", {
      method: "PATCH",
      body: JSON.stringify({
        fullName: "Ibu Sari Demo",
        currentPin: "123456",
        newPin: "654321",
      }),
    });

    const relogin = await apiFetch<BackendAuthSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone: "081227009988", pin: "654321" }),
    });
    expect(relogin.user.fullName).toBe("Ibu Sari Demo");
  });

  it("recalculates menu HPP and margin when ingredient unit price changes", async () => {
    const beforeProducts = await apiFetch<BackendProduct[]>("/products");
    const bakpiaBefore = beforeProducts.find((p) => p.id === "prod-bakpia-keju");
    expect(bakpiaBefore).toBeDefined();
    const hppBefore = bakpiaBefore!.hpp;

    await apiFetch<BackendIngredient>("/ingredients/ing-keju", {
      method: "PATCH",
      body: JSON.stringify({ lastUnitPrice: 120000, trend: "naik" }),
    });

    const afterProducts = await apiFetch<BackendProduct[]>("/products");
    const bakpiaAfter = afterProducts.find((p) => p.id === "prod-bakpia-keju");
    expect(bakpiaAfter!.hpp).toBeGreaterThan(hppBefore);
    expect(bakpiaAfter!.marginPct).toBeLessThan(bakpiaBefore!.marginPct);
  });

  it("records POS sales accurately and deducts recipe ingredient stocks", async () => {
    const ingsBefore = await apiFetch<BackendIngredient[]>("/ingredients");
    const tepungBefore = ingsBefore.find((i) => i.id === "ing-tepung")!.currentStock;

    const sale = await apiFetch<BackendSale>("/sales", {
      method: "POST",
      body: JSON.stringify({
        items: [{ productId: "prod-bakpia-keju", qty: 2 }],
        note: "Demo Pelanggan",
        source: "pos",
      }),
    });

    expect(sale.totalRevenue).toBe(90000);
    expect(sale.totalHpp).toBeGreaterThan(0);
    expect(sale.totalProfit).toBe(sale.totalRevenue - sale.totalHpp);

    const ingsAfter = await apiFetch<BackendIngredient[]>("/ingredients");
    const tepungAfter = ingsAfter.find((i) => i.id === "ing-tepung")!.currentStock;
    // prod-bakpia-keju uses 0.35 kg tepung per box -> 2 * 0.35 = 0.7 kg deducted
    expect(tepungAfter).toBeCloseTo(tepungBefore - 0.7, 2);
  });

  it("parses Javanese voice purchase transcript, updates stock, and stores purchase history", async () => {
    const ingsBefore = await apiFetch<BackendIngredient[]>("/ingredients");
    const bawangBefore = ingsBefore.find((i) => i.id === "ing-bawang")!.currentStock;

    const formData = new FormData();
    formData.append("sourceType", "voice_note");
    formData.append("transcript", "Tuku bawang merah 3 kilo rego 135rb");

    const scanRes = await apiFetch<{
      extractedItems: {
        ingredientName: string;
        qty: number;
        unit: string;
        newUnitPrice: number;
      }[];
    }>("/ai/scan-purchase", {
      method: "POST",
      body: formData,
    });

    expect(scanRes.extractedItems.length).toBe(1);
    expect(scanRes.extractedItems[0].ingredientName).toBe("Bawang Merah Brebes");
    expect(scanRes.extractedItems[0].qty).toBe(3);
    expect(scanRes.extractedItems[0].newUnitPrice).toBe(45000);

    const ingsAfter = await apiFetch<BackendIngredient[]>("/ingredients");
    const bawangAfter = ingsAfter.find((i) => i.id === "ing-bawang")!.currentStock;
    expect(bawangAfter).toBeCloseTo(bawangBefore + 3, 2);

    const purchases = await apiFetch<BackendPurchase[]>("/purchases");
    expect(purchases[0].sourceType).toBe("voice_note");
    expect(purchases[0].totalSpent).toBe(135000);
  });

  it("parses WhatsApp order text into structured pending orders", async () => {
    const res = await apiFetch<BackendParseOrdersResponse>("/ai/parse-orders", {
      method: "POST",
      body: JSON.stringify({
        rawText: "Pak Budi pesen Bakpia Keju 3 box karo Wedang Uwuh 2 gelas",
      }),
    });

    expect(res.parsedOrders.length).toBe(1);
    expect(res.parsedOrders[0].customerName).toBe("Pak Budi");
    expect(res.parsedOrders[0].items.length).toBe(2);
    expect(res.parsedOrders[0].totalAmount).toBe(45000 * 3 + 15000 * 2);

    const orders = await apiFetch<BackendOrder[]>("/orders");
    expect(orders[0].customerName).toBe("Pak Budi");
    expect(orders[0].status).toBe("pending");
  });

  it("triggers reminders and creates an unread notification with today date", async () => {
    const notifsBefore = await apiFetch<BackendNotification[]>("/notifications");
    await apiFetch("/reminders/rem-pagi/trigger", { method: "POST" });

    const reminders = await apiFetch<BackendReminder[]>("/reminders");
    const triggered = reminders.find((r) => r.id === "rem-pagi");
    expect(triggered?.lastTriggeredDate).toBe(new Date().toISOString().slice(0, 10));

    const notifsAfter = await apiFetch<BackendNotification[]>("/notifications");
    expect(notifsAfter.length).toBe(notifsBefore.length + 1);
    expect(notifsAfter[0].kind).toBe("reminder");
  });
});
