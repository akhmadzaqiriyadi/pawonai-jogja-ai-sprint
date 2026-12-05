import { afterEach, describe, expect, it } from "bun:test";
import {
  dataUrlToBase64,
  getPawonWsUrl,
  mapActivityLog,
  mapIngredientToMaster,
  mapNotification,
  mapProductToMenu,
  mapReminder,
  mapSaleRecord,
  mapShoppingItem,
  mapStoreProfile,
  mapSupplier,
  resolveApiBaseUrl,
} from "./api";

describe("resolveApiBaseUrl and getPawonWsUrl", () => {
  const originalUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalWsUrl = process.env.NEXT_PUBLIC_WS_URL;

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = originalUrl;
    }
    if (originalWsUrl === undefined) {
      delete process.env.NEXT_PUBLIC_WS_URL;
    } else {
      process.env.NEXT_PUBLIC_WS_URL = originalWsUrl;
    }
  });

  it("returns empty string when NEXT_PUBLIC_API_URL is unset", () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    expect(resolveApiBaseUrl()).toBe("");
  });

  it("strips trailing slashes from configured API URL", () => {
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:8080///";
    expect(resolveApiBaseUrl()).toBe("http://127.0.0.1:8080");
  });

  it("derives wss WebSocket URL from deployed https NEXT_PUBLIC_API_URL", () => {
    delete process.env.NEXT_PUBLIC_WS_URL;
    process.env.NEXT_PUBLIC_API_URL = "https://api-pawon-sprint.uchfastlab.it.com/";
    expect(getPawonWsUrl()).toBe(
      "wss://api-pawon-sprint.uchfastlab.it.com/api/v1/pawon/ws"
    );
  });
});

describe("Deployed Backend DTO Mappers", () => {
  it("maps live StoreProfileDto and SupplierDto", () => {
    const profile = mapStoreProfile({
      id: "00000000-0000-0000-0000-000000000001",
      storeName: "Bakpia & Dapur Pawon Jogja",
      ownerName: "Bu Sari",
      phone: "081227009988",
      address: "Jl. Malioboro No. 42, Yogyakarta",
      targetMarginPct: 35.0,
      demoTimeOverride: null,
      updatedAt: "2026-12-05T04:00:00Z",
    });
    expect(profile.name).toBe("Bakpia & Dapur Pawon Jogja");
    expect(profile.owner).toBe("Bu Sari");
    expect(profile.location).toBe("Jl. Malioboro No. 42, Yogyakarta");
    expect(profile.targetMargin).toBe(35);

    const supplier = mapSupplier({
      id: "sup-1",
      name: "Agen Rempah Imogiri",
      phone: "081328009900",
      marketLocation: "Pasar Imogiri",
      notes: "Jahe emprit, kayu secang",
      createdAt: "2026-12-05T04:00:00Z",
      updatedAt: "2026-12-05T04:00:00Z",
    });
    expect(supplier.market).toBe("Pasar Imogiri");
    expect(supplier.category).toBe("Jahe emprit, kayu secang");
  });

  it("maps IngredientDto, ProductDto, ShoppingItemDto, and SaleDto", () => {
    const ing = mapIngredientToMaster({
      id: "ing-1",
      name: "Dus Bakpia (Box 20 Sekat)",
      unit: "pcs",
      currentStock: 18,
      minThreshold: 50,
      isLowStock: true,
      lastUnitPrice: 2000,
      previousUnitPrice: 1900,
      priceDeltaPct: 5.26,
      createdAt: "2026-12-05T04:00:00Z",
      updatedAt: "2026-12-05T04:00:00Z",
    });
    expect(ing.pricePerUnit).toBe(2000);
    expect(ing.trend).toBe("naik");

    const menu = mapProductToMenu({
      id: "prod-1",
      name: "Ayam Goreng Kremes",
      categoryId: "cat-1",
      categoryName: "Lauk & Gorengan",
      sellingPrice: 22000,
      unit: "porsi",
      hpp: 9930,
      marginAmount: 12070,
      marginPct: 54.86,
      recipes: [
        {
          ingredientId: "ing-ayam",
          ingredientName: "Ayam Kampung",
          unit: "ekor",
          qtyPerUnit: 0.25,
          lastUnitPrice: 32000,
          lineCost: 8000,
        },
      ],
      createdAt: "2026-12-05T04:00:00Z",
    });
    expect(menu.category).toBe("Lauk & Gorengan");
    expect(menu.sellPrice).toBe(22000);
    expect(menu.ingredients[0]?.cost).toBe(8000);

    const shop = mapShoppingItem({
      id: "shop-1",
      name: "Dus Bakpia",
      qtyAmount: 100,
      unit: "pcs",
      estimatedCost: 200000,
      supplierId: "sup-4",
      supplierName: "Percetakan Dus Pathok",
      isChecked: true,
      createdAt: "2026-12-05T04:00:00Z",
      updatedAt: "2026-12-05T04:00:00Z",
    });
    expect(shop.qty).toBe("100 pcs");
    expect(shop.supplier).toBe("Percetakan Dus Pathok");
    expect(shop.checked).toBe(true);

    const sale = mapSaleRecord({
      id: "sale-1",
      note: "Penjualan pagi",
      totalRevenue: 100000,
      totalHpp: 56000,
      totalProfit: 44000,
      items: [
        {
          id: "si-1",
          productId: "prod-1",
          productName: "Ayam Goreng Kremes",
          qty: 4,
          unitPrice: 25000,
          unitHpp: 14000,
        },
      ],
      createdAt: "2026-12-05T04:00:00Z",
    });
    expect(sale.items[0]?.sellPrice).toBe(25000);
    expect(sale.items[0]?.hpp).toBe(14000);
  });

  it("maps ActivityLogDto, NotificationDto, ReminderDto, and base64 image data URLs", () => {
    const log = mapActivityLog({
      id: "log-1",
      activityType: "sistem",
      actionLabel: "Sesi",
      title: "Login ke PawonAI",
      description: "Bu Sari masuk ke aplikasi",
      amountIdr: 0,
      createdAt: "2026-12-05T06:30:00Z",
    });
    expect(log.detail).toBe("Bu Sari masuk ke aplikasi");
    expect(log.type).toBe("sistem");

    const notif = mapNotification({
      id: "notif-1",
      notifType: "low_stock",
      title: "Stok Menipis",
      message: "Keju menipis",
      isRead: false,
      createdAt: "2026-12-05T06:30:00Z",
    });
    expect(notif.read).toBe(false);
    expect(notif.kind).toBe("low_stock");
    expect(notif.severity).toBe("warn");

    const reminder = mapReminder({
      id: "rem-1",
      title: "Belanja Pasar Pagi",
      scheduleHhmm: "05:30",
      frequency: "harian",
      reminderType: "belanja",
      isActive: true,
      createdAt: "2026-12-05T04:39:57Z",
    });
    expect(reminder.time).toBe("05:30");
    expect(reminder.repeat).toBe("harian");
    expect(reminder.targetRoute).toBe("/belanja");
    expect(reminder.active).toBe(true);

    const img = dataUrlToBase64("data:image/png;base64,iVBORw0KGgo=");
    expect(img).toEqual({ mimeType: "image/png", base64: "iVBORw0KGgo=" });
  });
});
