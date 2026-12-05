import type {
  BackendActivityLog,
  BackendAuthMe,
  BackendAuthSession,
  BackendCategory,
  BackendIngredient,
  BackendNotification,
  BackendOrder,
  BackendOrderItem,
  BackendParseOrdersResponse,
  BackendProduct,
  BackendPurchase,
  BackendPurchaseItem,
  BackendRecipeItem,
  BackendReminder,
  BackendSale,
  BackendSaleLineItem,
  BackendShoppingItem,
  BackendStoreProfile,
  BackendSupplier,
  BackendUser,
  RealtimeWsEvent,
} from "@/lib/api";
import type { ActivityLogType, OrderStatus } from "@/types/pawonai";

export const DEMO_DB_STORAGE_KEY = "pawonai_demo_db_v1";
export const DEMO_WS_EVENT = "pawonai:demo-ws";
export const DEMO_AUTH_TOKEN = "demo-token-pawonai";

export class MockApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_API === "true";
}

interface StoredRecipeRef {
  ingredientId: string;
  qtyPerUnit: number;
}

interface StoredProduct {
  id: string;
  name: string;
  category: string;
  sellingPrice: number;
  unit: string;
  recipeRefs: StoredRecipeRef[];
  createdAt: string;
}

interface DemoDatabase {
  pin: string;
  user: BackendUser;
  storeProfile: BackendStoreProfile;
  categories: BackendCategory[];
  suppliers: BackendSupplier[];
  ingredients: BackendIngredient[];
  products: StoredProduct[];
  shoppingItems: BackendShoppingItem[];
  sales: BackendSale[];
  orders: BackendOrder[];
  purchases: BackendPurchase[];
  activityLogs: BackendActivityLog[];
  notifications: BackendNotification[];
  reminders: BackendReminder[];
  nextSeq: number;
}

function daysAgoIso(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function minsAgoIso(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

function createSeedDatabase(): DemoDatabase {
  const now = new Date().toISOString();
  return {
    pin: "123456",
    nextSeq: 100,
    user: {
      id: "user-bu-sari",
      phone: "081227009988",
      fullName: "Ibu Sari Wahyuni",
      role: "owner",
      isActive: true,
      createdAt: daysAgoIso(90),
    },
    storeProfile: {
      name: "Dapur Bu Sari",
      owner: "Ibu Sari Wahyuni",
      location: "Prawirotaman, Yogyakarta",
      market: "Pasar Beringharjo",
      targetMargin: 30,
      updatedAt: now,
    },
    categories: [
      { id: "cat-1", name: "Bakpia & Kue", createdAt: daysAgoIso(60) },
      { id: "cat-2", name: "Menu Utama", createdAt: daysAgoIso(60) },
      { id: "cat-3", name: "Minuman", createdAt: daysAgoIso(60) },
      { id: "cat-4", name: "Paket Hampers", createdAt: daysAgoIso(45) },
    ],
    suppliers: [
      {
        id: "sup-1",
        name: "Kios Pak Slamet",
        category: "Bumbu & Sayur",
        market: "Pasar Beringharjo",
        phone: "081328114401",
        createdAt: daysAgoIso(50),
        updatedAt: daysAgoIso(2),
      },
      {
        id: "sup-2",
        name: "Toko Bahan Kue Laris",
        category: "Tepung, Mentega & Keju",
        market: "Pasar Kranggan",
        phone: "081568902211",
        createdAt: daysAgoIso(45),
        updatedAt: daysAgoIso(1),
      },
      {
        id: "sup-3",
        name: "Ayam Segar Bu Tumini",
        category: "Daging & Unggas",
        market: "Pasar Demangan",
        phone: "081226458877",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(1),
      },
      {
        id: "sup-4",
        name: "Grosir Sembako Makmur",
        category: "Beras, Gula & Minyak",
        market: "Pasar Giwangan",
        phone: "081745003312",
        createdAt: daysAgoIso(35),
        updatedAt: daysAgoIso(3),
      },
    ],
    ingredients: [
      {
        id: "ing-tepung",
        name: "Tepung Terigu Protein Sedang",
        unit: "kg",
        currentStock: 8.5,
        lastUnitPrice: 13500,
        minThreshold: 3,
        trend: "stabil",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(1),
      },
      {
        id: "ing-mentega",
        name: "Mentega Wijsman",
        unit: "kg",
        currentStock: 1.2,
        lastUnitPrice: 185000,
        minThreshold: 1.5,
        trend: "naik",
        createdAt: daysAgoIso(40),
        updatedAt: minsAgoIso(45),
      },
      {
        id: "ing-keju",
        name: "Keju Cheddar Parut",
        unit: "kg",
        currentStock: 0.9,
        lastUnitPrice: 92000,
        minThreshold: 1.2,
        trend: "naik",
        createdAt: daysAgoIso(40),
        updatedAt: minsAgoIso(30),
      },
      {
        id: "ing-kacang",
        name: "Kacang Hijau Kupas",
        unit: "kg",
        currentStock: 5.0,
        lastUnitPrice: 28000,
        minThreshold: 2.0,
        trend: "stabil",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(2),
      },
      {
        id: "ing-gula-jawa",
        name: "Gula Jawa Asli",
        unit: "kg",
        currentStock: 6.2,
        lastUnitPrice: 24000,
        minThreshold: 2.0,
        trend: "turun",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(3),
      },
      {
        id: "ing-ayam",
        name: "Ayam Kampung Segar",
        unit: "ekor",
        currentStock: 4,
        lastUnitPrice: 68000,
        minThreshold: 5,
        trend: "naik",
        createdAt: daysAgoIso(40),
        updatedAt: minsAgoIso(20),
      },
      {
        id: "ing-nangka",
        name: "Nangka Muda Cacah",
        unit: "kg",
        currentStock: 7.5,
        lastUnitPrice: 16000,
        minThreshold: 3.0,
        trend: "stabil",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(1),
      },
      {
        id: "ing-santan",
        name: "Santan Kelapa Kental",
        unit: "liter",
        currentStock: 4.5,
        lastUnitPrice: 22000,
        minThreshold: 2.0,
        trend: "stabil",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(1),
      },
      {
        id: "ing-bawang",
        name: "Bawang Merah Brebes",
        unit: "kg",
        currentStock: 3.2,
        lastUnitPrice: 42000,
        minThreshold: 1.5,
        trend: "naik",
        createdAt: daysAgoIso(40),
        updatedAt: minsAgoIso(75),
      },
      {
        id: "ing-jahe",
        name: "Jahe Emprit & Rempah",
        unit: "kg",
        currentStock: 2.8,
        lastUnitPrice: 36000,
        minThreshold: 1.0,
        trend: "turun",
        createdAt: daysAgoIso(40),
        updatedAt: daysAgoIso(2),
      },
    ],
    products: [
      {
        id: "prod-bakpia-keju",
        name: "Bakpia Keju Premium (Box 15)",
        category: "Bakpia & Kue",
        sellingPrice: 45000,
        unit: "box",
        createdAt: daysAgoIso(45),
        recipeRefs: [
          { ingredientId: "ing-tepung", qtyPerUnit: 0.35 },
          { ingredientId: "ing-mentega", qtyPerUnit: 0.06 },
          { ingredientId: "ing-keju", qtyPerUnit: 0.12 },
        ],
      },
      {
        id: "prod-bakpia-kacang",
        name: "Bakpia Kacang Hijau (Box 15)",
        category: "Bakpia & Kue",
        sellingPrice: 38000,
        unit: "box",
        createdAt: daysAgoIso(45),
        recipeRefs: [
          { ingredientId: "ing-tepung", qtyPerUnit: 0.35 },
          { ingredientId: "ing-kacang", qtyPerUnit: 0.25 },
          { ingredientId: "ing-gula-jawa", qtyPerUnit: 0.15 },
          { ingredientId: "ing-mentega", qtyPerUnit: 0.03 },
        ],
      },
      {
        id: "prod-gudeg-kendil",
        name: "Gudeg Kendil Ayam Suwir",
        category: "Menu Utama",
        sellingPrice: 65000,
        unit: "porsi",
        createdAt: daysAgoIso(40),
        // HPP ~ 49.900 -> Margin ~ 23% (below 30% target for demo margin alert)
        recipeRefs: [
          { ingredientId: "ing-nangka", qtyPerUnit: 0.5 },
          { ingredientId: "ing-ayam", qtyPerUnit: 0.45 },
          { ingredientId: "ing-santan", qtyPerUnit: 0.25 },
          { ingredientId: "ing-gula-jawa", qtyPerUnit: 0.15 },
          { ingredientId: "ing-bawang", qtyPerUnit: 0.05 },
        ],
      },
      {
        id: "prod-ayam-bacem",
        name: "Nasi Ayam Bacem Jogja",
        category: "Menu Utama",
        sellingPrice: 32000,
        unit: "porsi",
        createdAt: daysAgoIso(38),
        // HPP ~ 23.380 -> Margin ~ 27% (below 30% target)
        recipeRefs: [
          { ingredientId: "ing-ayam", qtyPerUnit: 0.25 },
          { ingredientId: "ing-gula-jawa", qtyPerUnit: 0.12 },
          { ingredientId: "ing-bawang", qtyPerUnit: 0.05 },
          { ingredientId: "ing-santan", qtyPerUnit: 0.06 },
        ],
      },
      {
        id: "prod-wedang-uwuh",
        name: "Wedang Uwuh Keraton",
        category: "Minuman",
        sellingPrice: 15000,
        unit: "gelas",
        createdAt: daysAgoIso(35),
        recipeRefs: [
          { ingredientId: "ing-jahe", qtyPerUnit: 0.08 },
          { ingredientId: "ing-gula-jawa", qtyPerUnit: 0.08 },
        ],
      },
      {
        id: "prod-hampers",
        name: "Hampers Oleh-Oleh Jogja",
        category: "Paket Hampers",
        sellingPrice: 115000,
        unit: "paket",
        createdAt: daysAgoIso(25),
        recipeRefs: [
          { ingredientId: "ing-tepung", qtyPerUnit: 0.7 },
          { ingredientId: "ing-keju", qtyPerUnit: 0.18 },
          { ingredientId: "ing-kacang", qtyPerUnit: 0.3 },
          { ingredientId: "ing-jahe", qtyPerUnit: 0.15 },
          { ingredientId: "ing-gula-jawa", qtyPerUnit: 0.25 },
        ],
      },
    ],
    shoppingItems: [
      {
        id: "shop-1",
        name: "Mentega Wijsman",
        qty: "2 kg",
        estimatedCost: 370000,
        supplier: "Toko Bahan Kue Laris",
        checked: false,
        createdAt: minsAgoIso(50),
        updatedAt: minsAgoIso(50),
      },
      {
        id: "shop-2",
        name: "Keju Cheddar Parut",
        qty: "2 kg",
        estimatedCost: 184000,
        supplier: "Toko Bahan Kue Laris",
        checked: false,
        createdAt: minsAgoIso(45),
        updatedAt: minsAgoIso(45),
      },
      {
        id: "shop-3",
        name: "Ayam Kampung Segar",
        qty: "8 ekor",
        estimatedCost: 544000,
        supplier: "Ayam Segar Bu Tumini",
        checked: false,
        createdAt: minsAgoIso(35),
        updatedAt: minsAgoIso(35),
      },
      {
        id: "shop-4",
        name: "Bawang Merah Brebes",
        qty: "3 kg",
        estimatedCost: 126000,
        supplier: "Kios Pak Slamet",
        checked: true,
        createdAt: daysAgoIso(1, 6, 30),
        updatedAt: daysAgoIso(1, 7, 15),
      },
    ],
    sales: [],
    orders: [
      {
        id: "ord-1",
        customerName: "Bu Ratna (UGM)",
        rawText: "Bu Ratna pesen Bakpia Keju 4 box sama Wedang Uwuh 5 gelas buat rapat jam 1 siang",
        totalAmount: 255000,
        status: "pending",
        items: [
          { productId: "prod-bakpia-keju", productName: "Bakpia Keju Premium (Box 15)", qty: 4, subtotal: 180000 },
          { productId: "prod-wedang-uwuh", productName: "Wedang Uwuh Keraton", qty: 5, subtotal: 75000 },
        ],
        createdAt: minsAgoIso(18),
      },
      {
        id: "ord-2",
        customerName: "Mas Dimas (Hotel Prawirotaman)",
        rawText: "Mas Dimas ambil Hampers Oleh-Oleh Jogja 2 paket + Bakpia Kacang Hijau 3 box",
        totalAmount: 344000,
        status: "confirmed",
        items: [
          { productId: "prod-hampers", productName: "Hampers Oleh-Oleh Jogja", qty: 2, subtotal: 230000 },
          { productId: "prod-bakpia-kacang", productName: "Bakpia Kacang Hijau (Box 15)", qty: 3, subtotal: 114000 },
        ],
        createdAt: minsAgoIso(95),
      },
      {
        id: "ord-3",
        customerName: "Mbak Rini (Malioboro)",
        rawText: "Mbak Rini order Gudeg Kendil 2 porsi & Nasi Ayam Bacem 4 porsi",
        totalAmount: 258000,
        status: "completed",
        items: [
          { productId: "prod-gudeg-kendil", productName: "Gudeg Kendil Ayam Suwir", qty: 2, subtotal: 130000 },
          { productId: "prod-ayam-bacem", productName: "Nasi Ayam Bacem Jogja", qty: 4, subtotal: 128000 },
        ],
        createdAt: daysAgoIso(1, 13, 20),
      },
    ],
    purchases: [
      {
        id: "pur-1",
        sourceType: "voice_note",
        rawTranscript: "Tuku brambang 3 kilo rego 126 ewu karo nangka enom 5 kilo 80 ewu neng Pak Slamet",
        totalSpent: 206000,
        items: [
          {
            ingredientId: "ing-bawang",
            ingredientName: "Bawang Merah Brebes",
            unit: "kg",
            qty: 3,
            unitPrice: 42000,
            previousUnitPrice: 36000,
            priceDeltaPct: 16.7,
          },
          {
            ingredientId: "ing-nangka",
            ingredientName: "Nangka Muda Cacah",
            unit: "kg",
            qty: 5,
            unitPrice: 16000,
            previousUnitPrice: 16000,
            priceDeltaPct: 0,
          },
        ],
        createdAt: minsAgoIso(75),
      },
      {
        id: "pur-2",
        sourceType: "receipt_photo",
        rawTranscript: "Nota Toko Bahan Kue Laris — Mentega Wijsman 2 kg & Keju Cheddar 1.5 kg",
        totalSpent: 508000,
        items: [
          {
            ingredientId: "ing-mentega",
            ingredientName: "Mentega Wijsman",
            unit: "kg",
            qty: 2,
            unitPrice: 185000,
            previousUnitPrice: 168000,
            priceDeltaPct: 10.1,
          },
          {
            ingredientId: "ing-keju",
            ingredientName: "Keju Cheddar Parut",
            unit: "kg",
            qty: 1.5,
            unitPrice: 92000,
            previousUnitPrice: 86000,
            priceDeltaPct: 7.0,
          },
        ],
        createdAt: daysAgoIso(2, 7, 40),
      },
      {
        id: "pur-3",
        sourceType: "manual",
        rawTranscript: "Belanja ayam kampung 6 ekor & santan 4 liter dari Pasar Demangan",
        totalSpent: 496000,
        items: [
          {
            ingredientId: "ing-ayam",
            ingredientName: "Ayam Kampung Segar",
            unit: "ekor",
            qty: 6,
            unitPrice: 68000,
            previousUnitPrice: 62000,
            priceDeltaPct: 9.7,
          },
          {
            ingredientId: "ing-santan",
            ingredientName: "Santan Kelapa Kental",
            unit: "liter",
            qty: 4,
            unitPrice: 22000,
            previousUnitPrice: 22000,
            priceDeltaPct: 0,
          },
        ],
        createdAt: daysAgoIso(4, 6, 50),
      },
    ],
    activityLogs: [
      {
        id: "log-1",
        title: "Peringatan Margin Tipis",
        detail: "Gudeg Kendil Ayam Suwir margin turun ke 23% akibat kenaikan harga ayam kampung.",
        type: "hpp",
        createdAt: minsAgoIso(22),
      },
      {
        id: "log-2",
        title: "Stok Mentega Wijsman Menipis",
        detail: "Sisa stok 1.2 kg (di bawah batas minimal 1.5 kg).",
        type: "stok",
        createdAt: minsAgoIso(45),
      },
      {
        id: "log-3",
        title: "Scan Suara Jawa Belanja Pasar",
        detail: "Bawang Merah Brebes (+3 kg) & Nangka Muda (+5 kg) dicatat dari Kios Pak Slamet.",
        type: "belanja",
        createdAt: minsAgoIso(75),
      },
      {
        id: "log-4",
        title: "Penjualan Kasir Dicatat",
        detail: "Order Bakpia Keju & Wedang Uwuh tercatat di kasir harian.",
        type: "kasir",
        createdAt: minsAgoIso(110),
      },
      {
        id: "log-5",
        title: "Sinkronisasi Katalog Supplier",
        detail: "Data kontak 4 supplier utama Pasar Beringharjo & Kranggan siap.",
        type: "supplier",
        createdAt: daysAgoIso(1, 9, 0),
      },
    ],
    notifications: [
      {
        id: "notif-1",
        kind: "low_stock",
        title: "Stok Mentega & Keju Menipis",
        message: "Mentega Wijsman tersisa 1.2 kg dan Keju Cheddar 0.9 kg. Segera masukkan rencana belanja.",
        severity: "warn",
        read: false,
        createdAt: minsAgoIso(25),
      },
      {
        id: "notif-2",
        kind: "low_margin",
        title: "Margin Gudeg Kendil di Bawah 30%",
        message: "Harga Ayam Kampung naik +9.7%, margin Gudeg Kendil sekarang 23%. Cek rekomendasi harga jual.",
        severity: "critical",
        read: false,
        createdAt: minsAgoIso(40),
      },
      {
        id: "notif-3",
        kind: "price_alert",
        title: "Harga Bawang Merah Naik +16.7%",
        message: "Harga terakhir Rp 42.000/kg di Kios Pak Slamet (sebelumnya Rp 36.000/kg).",
        severity: "warn",
        read: true,
        createdAt: minsAgoIso(75),
      },
      {
        id: "notif-4",
        kind: "order",
        title: "Pesanan WhatsApp Baru dari Bu Ratna",
        message: "4 box Bakpia Keju + 5 gelas Wedang Uwuh senilai Rp 255.000 menunggu konfirmasi.",
        severity: "info",
        read: true,
        createdAt: minsAgoIso(18),
      },
    ],
    reminders: [
      {
        id: "rem-pagi",
        title: "Cek Stok & Belanja Pasar Beringharjo",
        time: "05:30",
        repeat: "harian",
        targetRoute: "/belanja",
        active: true,
        createdAt: daysAgoIso(30),
      },
      {
        id: "rem-siang",
        title: "Rekap Order WhatsApp Siang",
        time: "11:30",
        repeat: "harian",
        targetRoute: "/kasir",
        active: true,
        createdAt: daysAgoIso(20),
      },
      {
        id: "rem-malam",
        title: "Tutup Kasir & Evaluasi Margin Harian",
        time: "20:30",
        repeat: "harian",
        targetRoute: "/laporan",
        active: true,
        createdAt: daysAgoIso(30),
      },
    ],
  };
}

function hydrateSeedSales(db: DemoDatabase): void {
  if (db.sales.length > 0) return;
  const prodMap = new Map(db.products.map((p) => [p.id, computeBackendProduct(p, db.ingredients)]));
  const buildSale = (
    id: string,
    lines: { productId: string; qty: number }[],
    note: string,
    source: "pos" | "ai-chat",
    createdAt: string
  ): BackendSale => {
    const items: BackendSaleLineItem[] = lines.map((l) => {
      const p = prodMap.get(l.productId)!;
      return {
        productId: p.id,
        productName: p.name,
        qty: l.qty,
        sellPrice: p.sellingPrice,
        hpp: p.hpp,
      };
    });
    const totalRevenue = items.reduce((a, it) => a + (it.sellPrice ?? 0) * it.qty, 0);
    const totalHpp = items.reduce((a, it) => a + (it.hpp ?? 0) * it.qty, 0);
    return {
      id,
      items,
      totalRevenue,
      totalHpp,
      totalProfit: totalRevenue - totalHpp,
      note,
      source,
      createdAt,
    };
  };

  db.sales = [
    buildSale(
      "sale-1",
      [
        { productId: "prod-bakpia-keju", qty: 5 },
        { productId: "prod-wedang-uwuh", qty: 4 },
      ],
      "Pelanggan Walk-in Pagi",
      "pos",
      minsAgoIso(110)
    ),
    buildSale(
      "sale-2",
      [
        { productId: "prod-gudeg-kendil", qty: 3 },
        { productId: "prod-ayam-bacem", qty: 4 },
      ],
      "Makan Siang Rombongan Wisata",
      "pos",
      minsAgoIso(55)
    ),
    buildSale(
      "sale-3",
      [
        { productId: "prod-bakpia-kacang", qty: 6 },
        { productId: "prod-hampers", qty: 2 },
      ],
      "Order WhatsApp Tamu Hotel",
      "ai-chat",
      daysAgoIso(2, 14, 15)
    ),
    buildSale(
      "sale-4",
      [
        { productId: "prod-bakpia-keju", qty: 7 },
        { productId: "prod-ayam-bacem", qty: 5 },
      ],
      "GoFood & GrabFood",
      "pos",
      daysAgoIso(4, 16, 40)
    ),
    buildSale(
      "sale-5",
      [
        { productId: "prod-hampers", qty: 4 },
        { productId: "prod-bakpia-keju", qty: 4 },
      ],
      "Pesanan Arisan Kantor",
      "pos",
      daysAgoIso(14, 11, 20)
    ),
    buildSale(
      "sale-6",
      [
        { productId: "prod-gudeg-kendil", qty: 5 },
        { productId: "prod-wedang-uwuh", qty: 8 },
      ],
      "Acara Komunitas Jogja",
      "pos",
      daysAgoIso(22, 18, 10)
    ),
    buildSale(
      "sale-7",
      [
        { productId: "prod-bakpia-kacang", qty: 10 },
        { productId: "prod-bakpia-keju", qty: 6 },
      ],
      "Oleh-oleh Libur Panjang",
      "pos",
      daysAgoIso(45, 15, 0)
    ),
  ];
}

let memoryDb: DemoDatabase | null = null;

function createInitialDb(): DemoDatabase {
  const seed = createSeedDatabase();
  hydrateSeedSales(seed);
  return seed;
}

function loadDb(): DemoDatabase {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(DEMO_DB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDatabase;
        if (parsed && Array.isArray(parsed.ingredients) && Array.isArray(parsed.products)) {
          memoryDb = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore parse/storage error and fall back to fresh seed
    }
  }
  if (!memoryDb) {
    memoryDb = createInitialDb();
    saveDb(memoryDb);
  }
  return memoryDb;
}

function saveDb(db: DemoDatabase): void {
  memoryDb = db;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEMO_DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function resetDemoDatabase(): void {
  memoryDb = createInitialDb();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEMO_DB_STORAGE_KEY, JSON.stringify(memoryDb));
    } catch {
      // ignore
    }
  }
}

function nextId(db: DemoDatabase, prefix: string): string {
  db.nextSeq += 1;
  return `${prefix}-${db.nextSeq}-${Date.now().toString(36)}`;
}

function computeBackendProduct(
  stored: StoredProduct,
  ingredients: BackendIngredient[]
): BackendProduct {
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const recipeItems: BackendRecipeItem[] = stored.recipeRefs.map((ref) => {
    const ing = ingMap.get(ref.ingredientId);
    return {
      ingredientId: ref.ingredientId,
      ingredientName: ing?.name ?? "Bahan",
      unit: ing?.unit ?? "gram",
      qtyPerUnit: ref.qtyPerUnit,
      unitPrice: ing?.lastUnitPrice ?? 0,
    };
  });
  const hpp = recipeItems.reduce(
    (acc, r) => acc + Math.round(r.qtyPerUnit * (r.unitPrice ?? 0)),
    0
  );
  const marginPct =
    stored.sellingPrice > 0
      ? Math.round(((stored.sellingPrice - hpp) / stored.sellingPrice) * 100)
      : 0;
  return {
    id: stored.id,
    name: stored.name,
    category: stored.category,
    sellingPrice: stored.sellingPrice,
    unit: stored.unit,
    hpp,
    marginPct,
    recipeItems,
    createdAt: stored.createdAt,
  };
}

function emitDemoWsEvent(event: RealtimeWsEvent): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent<RealtimeWsEvent>(DEMO_WS_EVENT, { detail: event }));
  } catch {
    // ignore in non-browser environment
  }
}

function pushNotificationInternal(
  db: DemoDatabase,
  input: {
    kind: string;
    title: string;
    message: string;
    severity: "info" | "warn" | "critical" | "success";
    invalidateKeys: string[];
    entity: string;
  }
): BackendNotification {
  const notif: BackendNotification = {
    id: nextId(db, "notif"),
    kind: input.kind,
    title: input.title,
    message: input.message,
    severity: input.severity,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications = [notif, ...db.notifications];
  emitDemoWsEvent({
    eventType: "notification.created",
    entity: input.entity,
    title: notif.title,
    message: notif.message,
    severity: input.severity,
    notificationId: notif.id,
    invalidateKeys: ["notifications", ...input.invalidateKeys],
    createdAt: notif.createdAt,
  });
  return notif;
}

function addActivityLogInternal(
  db: DemoDatabase,
  title: string,
  detail: string,
  type: ActivityLogType
): BackendActivityLog {
  const item: BackendActivityLog = {
    id: nextId(db, "log"),
    title,
    detail,
    type,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs = [item, ...db.activityLogs].slice(0, 60);
  return item;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  if (!digits.startsWith("0") && digits.length >= 8) return `0${digits}`;
  return digits;
}

function parseJsonBody<T>(init?: RequestInit): T {
  if (!init?.body || typeof init.body !== "string") {
    return {} as T;
  }
  return JSON.parse(init.body) as T;
}

interface ParsedPurchaseLine {
  ingredientName: string;
  qty: number;
  unit: string;
  newUnitPrice: number;
}

function normalizeUnit(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  if (u === "kilo" || u === "kilogram") return "kg";
  if (u === "gr" || u === "g") return "gram";
  if (u === "ltr" || u === "lt") return "liter";
  if (u === "biji" || u === "buah") return "butir";
  if (u === "iket") return "ikat";
  if (u === "bks") return "bungkus";
  return u || "kg";
}

function parseMoneyValue(rawNum: string, suffix?: string): number {
  const cleaned = rawNum.replace(/\./g, "").replace(",", ".");
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return 0;
  const suf = (suffix || "").toLowerCase();
  if (suf === "rb" || suf === "ribu" || suf === "ewu" || suf === "k") {
    return Math.round(val * 1000);
  }
  if (suf === "jt" || suf === "juta") {
    return Math.round(val * 1_000_000);
  }
  return Math.round(val);
}

function parsePurchaseTranscript(
  transcript: string,
  sourceType: "receipt_photo" | "voice_note" | "manual",
  ingredients: BackendIngredient[]
): ParsedPurchaseLine[] {
  const clean = transcript.trim();
  const isGenericReceipt =
    !clean ||
    /^scan nota belanja pasar$/i.test(clean);

  if (isGenericReceipt) {
    if (sourceType === "receipt_photo") {
      return [
        { ingredientName: "Mentega Wijsman", qty: 2, unit: "kg", newUnitPrice: 192000 },
        { ingredientName: "Keju Cheddar Parut", qty: 1.5, unit: "kg", newUnitPrice: 95000 },
        { ingredientName: "Tepung Terigu Protein Sedang", qty: 5, unit: "kg", newUnitPrice: 13800 },
      ];
    }
    return [
      { ingredientName: "Bawang Merah Brebes", qty: 2, unit: "kg", newUnitPrice: 44000 },
      { ingredientId: undefined, ingredientName: "Ayam Kampung Segar", qty: 3, unit: "ekor", newUnitPrice: 70000 } as ParsedPurchaseLine,
    ];
  }

  const segments = clean
    .split(/(?:,|\n|;|\bkaro\b|\blan\b|\bdan\b|\bsama\b|\+|\btambah\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedPurchaseLine[] = [];
  const priceTokenRe =
    /(?:rego|harga|rp\.?)?\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|ewu|k|jt|juta)?(?=\s*$|\s*(?:per|\/))/i;
  const fallbackMoneyRe = /(\d+(?:[.,]\d+)?)\s*(rb|ribu|ewu|k|jt|juta)\b/i;
  const qtyUnitRe =
    /(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilogram|gram|gr|ons|liter|ltr|lt|ml|butir|ekor|ikat|iket|pak|bungkus|bks|box|pcs)\b/i;

  for (const seg of segments) {
    let working = seg
      .replace(/^(?:tuku|beli|kulakan|belanja|ambil|pesan)\s+/i, "")
      .trim();

    let totalPrice = 0;
    const mFallback = working.match(fallbackMoneyRe);
    if (mFallback) {
      totalPrice = parseMoneyValue(mFallback[1], mFallback[2]);
      working = working.replace(mFallback[0], " ").trim();
    } else {
      const mPrice = working.match(priceTokenRe);
      if (mPrice && parseMoneyValue(mPrice[1], mPrice[2]) >= 500) {
        totalPrice = parseMoneyValue(mPrice[1], mPrice[2]);
        working = working.replace(mPrice[0], " ").trim();
      }
    }

    let qty = 1;
    let unit = "kg";
    const mQty = working.match(qtyUnitRe);
    if (mQty) {
      qty = Number(mQty[1].replace(",", ".")) || 1;
      unit = normalizeUnit(mQty[2]);
      working = working.replace(mQty[0], " ").trim();
    }

    const namePart = working
      .replace(/\b(?:rego|harga|rp|seko|dari|neng|di)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!namePart && results.length > 0) continue;
    const rawName = namePart || "Bahan Pasar";

    const matched = ingredients.find(
      (ing) =>
        ing.name.toLowerCase() === rawName.toLowerCase() ||
        ing.name.toLowerCase().includes(rawName.toLowerCase()) ||
        rawName.toLowerCase().includes(ing.name.toLowerCase().split(" ")[0])
    );

    const resolvedName = matched?.name ?? rawName.replace(/\b\w/g, (c) => c.toUpperCase());
    const resolvedUnit = mQty ? unit : matched?.unit ?? unit;
    const unitPrice =
      totalPrice > 0
        ? Math.round(totalPrice / Math.max(qty, 0.01))
        : matched?.lastUnitPrice || 25000;

    results.push({
      ingredientName: resolvedName,
      qty,
      unit: resolvedUnit,
      newUnitPrice: unitPrice,
    });
  }

  return results.length > 0
    ? results
    : [
        { ingredientName: "Bawang Merah Brebes", qty: 2, unit: "kg", newUnitPrice: 44000 },
      ];
}

function applyPurchaseItems(
  db: DemoDatabase,
  sourceType: "receipt_photo" | "voice_note" | "manual",
  rawTranscript: string,
  inputs: { ingredientId: string; qty: number; unitPrice: number }[]
): BackendPurchase {
  const now = new Date().toISOString();
  const items: BackendPurchaseItem[] = [];
  const priceAlerts: string[] = [];

  for (const input of inputs) {
    const ing = db.ingredients.find((i) => i.id === input.ingredientId);
    if (!ing) continue;
    const prevPrice = ing.lastUnitPrice;
    const deltaPct =
      prevPrice > 0
        ? Math.round(((input.unitPrice - prevPrice) / prevPrice) * 1000) / 10
        : 0;

    ing.currentStock = Math.round((ing.currentStock + input.qty) * 100) / 100;
    if (input.unitPrice > 0) {
      ing.lastUnitPrice = Math.round(input.unitPrice);
      ing.trend =
        deltaPct >= 3 ? "naik" : deltaPct <= -3 ? "turun" : "stabil";
    }
    ing.updatedAt = now;

    if (deltaPct > 10) {
      priceAlerts.push(`${ing.name} (+${deltaPct}%)`);
    }

    items.push({
      ingredientId: ing.id,
      ingredientName: ing.name,
      unit: ing.unit,
      qty: input.qty,
      unitPrice: Math.round(input.unitPrice),
      previousUnitPrice: prevPrice,
      priceDeltaPct: deltaPct,
    });
  }

  const totalSpent = items.reduce(
    (acc, it) => acc + Math.round(it.unitPrice * it.qty),
    0
  );

  const purchase: BackendPurchase = {
    id: nextId(db, "pur"),
    sourceType,
    rawTranscript: rawTranscript.trim() || "Catatan belanja pasar",
    totalSpent,
    items,
    createdAt: now,
  };
  db.purchases = [purchase, ...db.purchases];

  addActivityLogInternal(
    db,
    sourceType === "voice_note"
      ? "Scan Suara Jawa Belanja"
      : sourceType === "receipt_photo"
        ? "Scan Nota Belanja"
        : "Belanja Pasar Dicatat",
    `${items.map((i) => `${i.ingredientName} (+${i.qty} ${i.unit})`).join(", ")} · Total Rp ${totalSpent.toLocaleString("id-ID")}`,
    "belanja"
  );

  if (priceAlerts.length > 0) {
    pushNotificationInternal(db, {
      kind: "price_alert",
      entity: "price_alert",
      title: "Kenaikan Harga Bahan Terdeteksi",
      message: `${priceAlerts.join(", ")} naik signifikan. Cek HPP menu terkait.`,
      severity: "warn",
      invalidateKeys: ["ingredients", "products", "purchases"],
    });
  }

  return purchase;
}

function parseWhatsappOrderText(
  db: DemoDatabase,
  rawText: string
): {
  orders: BackendOrder[];
  totalEstimatedModal: number;
} {
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const computedProducts = db.products.map((p) =>
    computeBackendProduct(p, db.ingredients)
  );
  const createdOrders: BackendOrder[] = [];
  let totalEstimatedModal = 0;
  const now = new Date().toISOString();

  for (const line of lines.length > 0 ? lines : [rawText]) {
    const clean = line.trim();
    if (!clean) continue;

    // Try extracting customer name before "pesen", "pesan", "order", "ambil", or ":"
    let customerName = "Pelanggan WhatsApp";
    const custMatch = clean.match(
      /^([A-Za-z\s.]{2,32}?)\s*(?::|-|\b(?:pesen|pesan|order|ambil|beli|minta)\b)/i
    );
    if (custMatch) {
      customerName = custMatch[1].trim();
    }

    const items: BackendOrderItem[] = [];
    const clauses = clean
      .split(/(?:,|;|\+|\bkaro\b|\blan\b|\bdan\b|\bsama\b|&)/i)
      .map((c) => c.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const clauseLower = clause.toLowerCase();
      let bestProd: BackendProduct | null = null;
      let bestScore = 0;
      let bestKeyword = "";

      for (const prod of computedProducts) {
        const keywords = prod.name
          .toLowerCase()
          .replace(/\(.*?\)/g, "")
          .split(/\s+/)
          .filter((w) => w.length > 2 && !["premium", "jogja", "keraton", "paket", "nasi"].includes(w));

        const matched = keywords.filter((kw) => clauseLower.includes(kw));
        if (matched.length === 0) continue;
        const score = matched.length / keywords.length;
        if (score > bestScore || (score === bestScore && matched.length > (bestKeyword ? 1 : 0))) {
          bestScore = score;
          bestProd = prod;
          bestKeyword = matched[matched.length - 1];
        }
      }

      if (!bestProd || !bestKeyword) continue;

      const escaped = bestKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const qtyBefore = clauseLower.match(
        new RegExp(`(\\d+)\\s*(?:x|box|porsi|gelas|paket)?\\s*[^\\d,]*${escaped}`)
      );
      const qtyAfter = clauseLower.match(
        new RegExp(`${escaped}[^\\d\\n]{0,24}?(\\d+)`)
      );
      const qtyAny = clauseLower.match(/(\d+)/);
      const qty = Number(qtyAfter?.[1] ?? qtyBefore?.[1] ?? qtyAny?.[1] ?? 1) || 1;

      const existing = items.find((it) => it.productId === bestProd!.id);
      if (existing) {
        existing.qty += qty;
        existing.subtotal = bestProd.sellingPrice * existing.qty;
      } else {
        items.push({
          productId: bestProd.id,
          productName: bestProd.name,
          qty,
          subtotal: bestProd.sellingPrice * qty,
        });
      }
      totalEstimatedModal += bestProd.hpp * qty;
    }

    if (items.length === 0 && computedProducts.length > 0) {
      const fallbackProd = computedProducts[0];
      const numMatch = clean.match(/(\d+)/);
      const qty = Math.max(1, Number(numMatch?.[1] ?? 2));
      items.push({
        productId: fallbackProd.id,
        productName: fallbackProd.name,
        qty,
        subtotal: fallbackProd.sellingPrice * qty,
      });
      totalEstimatedModal += fallbackProd.hpp * qty;
    }

    const totalAmount = items.reduce((a, it) => a + it.subtotal, 0);
    const order: BackendOrder = {
      id: nextId(db, "ord"),
      customerName,
      rawText: clean,
      totalAmount,
      status: "pending",
      items,
      createdAt: now,
    };
    createdOrders.push(order);
  }

  db.orders = [...createdOrders, ...db.orders];
  if (createdOrders.length > 0) {
    addActivityLogInternal(
      db,
      "Parse Order WhatsApp AI",
      `${createdOrders.length} pesanan baru dari chat WA siap diproses.`,
      "kasir"
    );
  }

  return { orders: createdOrders, totalEstimatedModal };
}

async function maybeDemoDelay(path: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (path.startsWith("/ai/")) {
    await new Promise((resolve) => setTimeout(resolve, 220));
  }
}

export async function handleMockApiRequest<T>(
  rawPath: string,
  init: RequestInit = {}
): Promise<T> {
  const path = rawPath.split("?")[0];
  const method = (init.method || "GET").toUpperCase();
  await maybeDemoDelay(path);

  const db = loadDb();
  const now = new Date().toISOString();

  // --- AUTH ---
  if (path === "/auth/login" && method === "POST") {
    const body = parseJsonBody<{ phone?: string; pin?: string }>(init);
    const pin = (body.pin || "").trim();
    if (pin !== db.pin) {
      throw new MockApiError(401, `PIN salah. Gunakan PIN demo ${db.pin}.`);
    }
    const phone = body.phone ? normalizePhone(body.phone) : db.user.phone;
    if (phone && phone !== db.user.phone) {
      db.user.phone = phone;
    }
    addActivityLogInternal(
      db,
      "Masuk Akun PawonAI",
      `${db.user.fullName} masuk ke sesi ${db.storeProfile.name}.`,
      "sistem"
    );
    saveDb(db);
    const session: BackendAuthSession = {
      token: DEMO_AUTH_TOKEN,
      expiresAt: daysAgoIso(-7),
      user: db.user,
      storeProfile: db.storeProfile,
    };
    return session as T;
  }

  if (path === "/auth/me" && method === "GET") {
    const me: BackendAuthMe = {
      user: db.user,
      storeProfile: db.storeProfile,
    };
    return me as T;
  }

  if (path === "/auth/me" && method === "PATCH") {
    const body = parseJsonBody<{
      fullName?: string;
      currentPin?: string;
      newPin?: string;
    }>(init);
    if (body.newPin?.trim()) {
      if ((body.currentPin || "").trim() !== db.pin) {
        throw new MockApiError(400, "PIN lama tidak sesuai.");
      }
      if (!/^[0-9]{6}$/.test(body.newPin.trim())) {
        throw new MockApiError(400, "PIN baru harus 6 digit angka.");
      }
      db.pin = body.newPin.trim();
    }
    if (body.fullName?.trim()) {
      db.user.fullName = body.fullName.trim();
    }
    addActivityLogInternal(
      db,
      "Update Profil Akun Pemilik",
      `Data akun ${db.user.fullName} diperbarui.`,
      "sistem"
    );
    saveDb(db);
    return db.user as T;
  }

  if (path === "/auth/logout" && method === "POST") {
    addActivityLogInternal(
      db,
      "Keluar Akun PawonAI",
      `${db.user.fullName} keluar dari sesi warung.`,
      "sistem"
    );
    saveDb(db);
    return undefined as T;
  }

  // --- STORE PROFILE ---
  if (path === "/store-profile" && method === "GET") {
    return db.storeProfile as T;
  }

  if (path === "/store-profile" && method === "PUT") {
    const body = parseJsonBody<Partial<BackendStoreProfile>>(init);
    db.storeProfile = {
      ...db.storeProfile,
      ...body,
      updatedAt: now,
    };
    addActivityLogInternal(
      db,
      "Update Profil Toko",
      `Profil ${db.storeProfile.name} (Target Margin ${db.storeProfile.targetMargin}%) diperbarui.`,
      "sistem"
    );
    saveDb(db);
    return db.storeProfile as T;
  }

  // --- CATEGORIES ---
  if (path === "/categories" && method === "GET") {
    return db.categories as T;
  }

  if (path === "/categories" && method === "POST") {
    const body = parseJsonBody<{ name: string }>(init);
    const created: BackendCategory = {
      id: nextId(db, "cat"),
      name: body.name.trim(),
      createdAt: now,
    };
    db.categories = [...db.categories, created];
    addActivityLogInternal(db, "Tambah Kategori Menu", created.name, "sistem");
    saveDb(db);
    return created as T;
  }

  const catMatch = path.match(/^\/categories\/([^/]+)$/);
  if (catMatch && method === "PATCH") {
    const id = catMatch[1];
    const body = parseJsonBody<{ name: string }>(init);
    const target = db.categories.find((c) => c.id === id);
    if (!target) throw new MockApiError(404, "Kategori tidak ditemukan");
    const oldName = target.name;
    target.name = body.name.trim();
    db.products = db.products.map((p) =>
      p.category === oldName ? { ...p, category: target.name } : p
    );
    addActivityLogInternal(
      db,
      "Edit Kategori Menu",
      `${oldName} diubah menjadi ${target.name}`,
      "sistem"
    );
    saveDb(db);
    return target as T;
  }

  if (catMatch && method === "DELETE") {
    const id = catMatch[1];
    const target = db.categories.find((c) => c.id === id);
    db.categories = db.categories.filter((c) => c.id !== id);
    if (target) {
      addActivityLogInternal(db, "Hapus Kategori Menu", target.name, "sistem");
    }
    saveDb(db);
    return undefined as T;
  }

  // --- SUPPLIERS ---
  if (path === "/suppliers" && method === "GET") {
    return db.suppliers as T;
  }

  if (path === "/suppliers" && method === "POST") {
    const body = parseJsonBody<Omit<BackendSupplier, "id" | "createdAt" | "updatedAt">>(init);
    const created: BackendSupplier = {
      id: nextId(db, "sup"),
      name: body.name,
      category: body.category,
      market: body.market,
      phone: body.phone,
      createdAt: now,
      updatedAt: now,
    };
    db.suppliers = [created, ...db.suppliers];
    addActivityLogInternal(
      db,
      "Tambah Supplier Baru",
      `${created.name} · ${created.market}`,
      "supplier"
    );
    saveDb(db);
    return created as T;
  }

  const supMatch = path.match(/^\/suppliers\/([^/]+)$/);
  if (supMatch && method === "PATCH") {
    const id = supMatch[1];
    const body = parseJsonBody<Partial<BackendSupplier>>(init);
    const target = db.suppliers.find((s) => s.id === id);
    if (!target) throw new MockApiError(404, "Supplier tidak ditemukan");
    Object.assign(target, body, { updatedAt: now });
    addActivityLogInternal(db, "Edit Data Supplier", target.name, "supplier");
    saveDb(db);
    return target as T;
  }

  if (supMatch && method === "DELETE") {
    const id = supMatch[1];
    const target = db.suppliers.find((s) => s.id === id);
    db.suppliers = db.suppliers.filter((s) => s.id !== id);
    if (target) {
      addActivityLogInternal(db, "Hapus Supplier", target.name, "supplier");
    }
    saveDb(db);
    return undefined as T;
  }

  // --- INGREDIENTS ---
  if (path === "/ingredients" && method === "GET") {
    return db.ingredients as T;
  }

  if (path === "/ingredients" && method === "POST") {
    const body = parseJsonBody<Partial<BackendIngredient>>(init);
    const created: BackendIngredient = {
      id: nextId(db, "ing"),
      name: (body.name || "Bahan Baru").trim(),
      unit: (body.unit || "kg").trim(),
      currentStock: Number(body.currentStock ?? 0),
      lastUnitPrice: Number(body.lastUnitPrice ?? 0),
      minThreshold: Number(body.minThreshold ?? 2),
      trend: body.trend || "stabil",
      createdAt: now,
      updatedAt: now,
    };
    db.ingredients = [created, ...db.ingredients];
    addActivityLogInternal(
      db,
      "Tambah Bahan Baku",
      `${created.name} (${created.currentStock} ${created.unit})`,
      "stok"
    );
    saveDb(db);
    return created as T;
  }

  const ingMatch = path.match(/^\/ingredients\/([^/]+)$/);
  if (ingMatch && method === "PATCH") {
    const id = ingMatch[1];
    const body = parseJsonBody<Partial<BackendIngredient>>(init);
    const target = db.ingredients.find((i) => i.id === id);
    if (!target) throw new MockApiError(404, "Bahan tidak ditemukan");
    const prevPrice = target.lastUnitPrice;
    const prevStock = target.currentStock;
    Object.assign(target, body, { updatedAt: now });

    if (body.lastUnitPrice !== undefined && body.lastUnitPrice !== prevPrice) {
      addActivityLogInternal(
        db,
        "Update Harga Bahan & HPP",
        `${target.name}: Rp ${prevPrice.toLocaleString("id-ID")} → Rp ${target.lastUnitPrice.toLocaleString("id-ID")}/${target.unit}`,
        "hpp"
      );
    } else if (body.currentStock !== undefined && body.currentStock !== prevStock) {
      addActivityLogInternal(
        db,
        "Update Stok Bahan",
        `${target.name} kini ${target.currentStock} ${target.unit}`,
        "stok"
      );
    }

    if (target.currentStock <= target.minThreshold && prevStock > target.minThreshold) {
      pushNotificationInternal(db, {
        kind: "low_stock",
        entity: "low_stock",
        title: `Stok ${target.name} Menipis`,
        message: `Sisa ${target.currentStock} ${target.unit} (batas min ${target.minThreshold} ${target.unit}).`,
        severity: "warn",
        invalidateKeys: ["ingredients"],
      });
    }

    saveDb(db);
    return target as T;
  }

  if (ingMatch && method === "DELETE") {
    const id = ingMatch[1];
    const target = db.ingredients.find((i) => i.id === id);
    db.ingredients = db.ingredients.filter((i) => i.id !== id);
    if (target) {
      addActivityLogInternal(db, "Hapus Bahan Baku", target.name, "stok");
    }
    saveDb(db);
    return undefined as T;
  }

  // --- PRODUCTS / MENUS ---
  if (path === "/products" && method === "GET") {
    return db.products.map((p) => computeBackendProduct(p, db.ingredients)) as T;
  }

  if (path === "/products" && method === "POST") {
    const body = parseJsonBody<{
      name: string;
      category: string;
      sellingPrice: number;
      unit?: string;
      recipeItems: { ingredientId: string; qtyPerUnit: number }[];
    }>(init);
    const created: StoredProduct = {
      id: nextId(db, "prod"),
      name: body.name.trim(),
      category: body.category || "Menu Utama",
      sellingPrice: Math.max(1, Math.round(body.sellingPrice)),
      unit: body.unit || "porsi",
      recipeRefs: (body.recipeItems || []).map((r) => ({
        ingredientId: r.ingredientId,
        qtyPerUnit: r.qtyPerUnit,
      })),
      createdAt: now,
    };
    db.products = [created, ...db.products];
    addActivityLogInternal(
      db,
      "Tambah Menu Baru",
      `${created.name} · Harga jual Rp ${created.sellingPrice.toLocaleString("id-ID")}`,
      "hpp"
    );
    saveDb(db);
    return computeBackendProduct(created, db.ingredients) as T;
  }

  const prodMatch = path.match(/^\/products\/([^/]+)$/);
  if (prodMatch && (method === "PUT" || method === "PATCH")) {
    const id = prodMatch[1];
    const body = parseJsonBody<{
      name: string;
      category: string;
      sellingPrice: number;
      unit?: string;
      recipeItems: { ingredientId: string; qtyPerUnit: number }[];
    }>(init);
    const target = db.products.find((p) => p.id === id);
    if (!target) throw new MockApiError(404, "Menu tidak ditemukan");
    target.name = body.name.trim();
    target.category = body.category || target.category;
    target.sellingPrice = Math.max(1, Math.round(body.sellingPrice));
    if (body.unit) target.unit = body.unit;
    if (Array.isArray(body.recipeItems)) {
      target.recipeRefs = body.recipeItems.map((r) => ({
        ingredientId: r.ingredientId,
        qtyPerUnit: r.qtyPerUnit,
      }));
    }
    addActivityLogInternal(
      db,
      "Edit Menu & Resep",
      `${target.name} · Harga jual Rp ${target.sellingPrice.toLocaleString("id-ID")}`,
      "hpp"
    );
    saveDb(db);
    return computeBackendProduct(target, db.ingredients) as T;
  }

  if (prodMatch && method === "DELETE") {
    const id = prodMatch[1];
    const target = db.products.find((p) => p.id === id);
    db.products = db.products.filter((p) => p.id !== id);
    if (target) {
      addActivityLogInternal(db, "Hapus Menu", target.name, "hpp");
    }
    saveDb(db);
    return undefined as T;
  }

  // --- SHOPPING ITEMS ---
  if (path === "/shopping-items" && method === "GET") {
    return db.shoppingItems as T;
  }

  if (path === "/shopping-items" && method === "POST") {
    const body = parseJsonBody<Partial<BackendShoppingItem>>(init);
    const created: BackendShoppingItem = {
      id: nextId(db, "shop"),
      name: (body.name || "Belanjaan").trim(),
      qty: body.qty || "1 kg",
      estimatedCost: Math.max(0, Math.round(body.estimatedCost ?? 0)),
      supplier: body.supplier || db.storeProfile.market,
      checked: Boolean(body.checked),
      createdAt: now,
      updatedAt: now,
    };
    db.shoppingItems = [created, ...db.shoppingItems];
    addActivityLogInternal(
      db,
      "Tambah Daftar Belanja",
      `${created.name} (${created.qty})`,
      "belanja"
    );
    saveDb(db);
    return created as T;
  }

  const shopMatch = path.match(/^\/shopping-items\/([^/]+)$/);
  if (shopMatch && method === "PATCH") {
    const id = shopMatch[1];
    const body = parseJsonBody<Partial<BackendShoppingItem>>(init);
    const target = db.shoppingItems.find((s) => s.id === id);
    if (!target) throw new MockApiError(404, "Item belanja tidak ditemukan");
    Object.assign(target, body, { updatedAt: now });
    saveDb(db);
    return target as T;
  }

  if (shopMatch && method === "DELETE") {
    const id = shopMatch[1];
    db.shoppingItems = db.shoppingItems.filter((s) => s.id !== id);
    saveDb(db);
    return undefined as T;
  }

  // --- SALES ---
  if (path === "/sales" && method === "GET") {
    return db.sales as T;
  }

  if (path === "/sales" && method === "POST") {
    const body = parseJsonBody<{
      items: { productId: string; qty: number }[];
      note?: string;
      source?: "pos" | "ai-chat";
    }>(init);
    const computedMap = new Map(
      db.products.map((p) => [p.id, computeBackendProduct(p, db.ingredients)])
    );
    const lineItems: BackendSaleLineItem[] = (body.items || []).map((it) => {
      const p = computedMap.get(it.productId);
      if (!p) throw new MockApiError(404, "Produk tidak ditemukan");
      return {
        productId: p.id,
        productName: p.name,
        qty: it.qty,
        sellPrice: p.sellingPrice,
        hpp: p.hpp,
      };
    });

    // Deduct stock based on recipe
    for (const it of body.items || []) {
      const storedProd = db.products.find((p) => p.id === it.productId);
      if (!storedProd) continue;
      for (const ref of storedProd.recipeRefs) {
        const ing = db.ingredients.find((i) => i.id === ref.ingredientId);
        if (!ing) continue;
        const prev = ing.currentStock;
        ing.currentStock = Math.max(
          0,
          Math.round((ing.currentStock - ref.qtyPerUnit * it.qty) * 100) / 100
        );
        ing.updatedAt = now;
        if (ing.currentStock <= ing.minThreshold && prev > ing.minThreshold) {
          pushNotificationInternal(db, {
            kind: "low_stock",
            entity: "low_stock",
            title: `Stok ${ing.name} Menipis`,
            message: `Tersisa ${ing.currentStock} ${ing.unit} setelah penjualan kasir.`,
            severity: "warn",
            invalidateKeys: ["ingredients"],
          });
        }
      }
    }

    const totalRevenue = lineItems.reduce((a, l) => a + (l.sellPrice ?? 0) * l.qty, 0);
    const totalHpp = lineItems.reduce((a, l) => a + (l.hpp ?? 0) * l.qty, 0);
    const sale: BackendSale = {
      id: nextId(db, "sale"),
      items: lineItems,
      totalRevenue,
      totalHpp,
      totalProfit: totalRevenue - totalHpp,
      note: (body.note || "").trim(),
      source: body.source || "pos",
      createdAt: now,
    };
    db.sales = [sale, ...db.sales];
    addActivityLogInternal(
      db,
      "Penjualan Kasir Dicatat",
      `${lineItems.map((i) => `${i.productName} x${i.qty}`).join(", ")} · Omzet Rp ${totalRevenue.toLocaleString("id-ID")}`,
      "kasir"
    );
    saveDb(db);
    return sale as T;
  }

  const saleMatch = path.match(/^\/sales\/([^/]+)$/);
  if (saleMatch && method === "PATCH") {
    const id = saleMatch[1];
    const body = parseJsonBody<{
      items: { productId: string; qty: number }[];
      note?: string;
    }>(init);
    const target = db.sales.find((s) => s.id === id);
    if (!target) throw new MockApiError(404, "Transaksi penjualan tidak ditemukan");
    const computedMap = new Map(
      db.products.map((p) => [p.id, computeBackendProduct(p, db.ingredients)])
    );
    const oldItemMap = new Map(target.items.map((it) => [it.productId, it]));
    const nextItems: BackendSaleLineItem[] = body.items.map((it) => {
      const p = computedMap.get(it.productId);
      const oldIt = oldItemMap.get(it.productId);
      return {
        productId: it.productId,
        productName: p?.name || oldIt?.productName || "Menu",
        qty: it.qty,
        sellPrice: p?.sellingPrice ?? oldIt?.sellPrice ?? 0,
        hpp: p?.hpp ?? oldIt?.hpp ?? 0,
      };
    });
    target.items = nextItems;
    target.note = (body.note ?? target.note).trim();
    target.totalRevenue = nextItems.reduce((a, l) => a + (l.sellPrice ?? 0) * l.qty, 0);
    target.totalHpp = nextItems.reduce((a, l) => a + (l.hpp ?? 0) * l.qty, 0);
    target.totalProfit = target.totalRevenue - target.totalHpp;
    addActivityLogInternal(
      db,
      "Edit Transaksi Kasir",
      `Koreksi penjualan senilai Rp ${target.totalRevenue.toLocaleString("id-ID")}`,
      "kasir"
    );
    saveDb(db);
    return target as T;
  }

  if (saleMatch && method === "DELETE") {
    const id = saleMatch[1];
    db.sales = db.sales.filter((s) => s.id !== id);
    addActivityLogInternal(db, "Hapus Transaksi Kasir", `ID ${id}`, "kasir");
    saveDb(db);
    return undefined as T;
  }

  // --- ORDERS ---
  if (path === "/orders" && method === "GET") {
    return db.orders as T;
  }

  const ordStatusMatch = path.match(/^\/orders\/([^/]+)\/status$/);
  if (ordStatusMatch && method === "PATCH") {
    const id = ordStatusMatch[1];
    const body = parseJsonBody<{ status: OrderStatus }>(init);
    const target = db.orders.find((o) => o.id === id);
    if (!target) throw new MockApiError(404, "Pesanan tidak ditemukan");
    target.status = body.status;
    addActivityLogInternal(
      db,
      "Update Status Pesanan",
      `${target.customerName} → ${target.status}`,
      "kasir"
    );
    saveDb(db);
    return target as T;
  }

  const ordMatch = path.match(/^\/orders\/([^/]+)$/);
  if (ordMatch && method === "PATCH") {
    const id = ordMatch[1];
    const body = parseJsonBody<{
      customerName: string;
      rawText?: string;
      status?: OrderStatus;
      items: { productId: string; qty: number }[];
    }>(init);
    const target = db.orders.find((o) => o.id === id);
    if (!target) throw new MockApiError(404, "Pesanan tidak ditemukan");
    const computedMap = new Map(
      db.products.map((p) => [p.id, computeBackendProduct(p, db.ingredients)])
    );
    const oldItemMap = new Map(target.items.map((it) => [it.productId, it]));
    const nextItems: BackendOrderItem[] = body.items.map((it) => {
      const p = computedMap.get(it.productId);
      const oldIt = oldItemMap.get(it.productId);
      const unitPrice = p
        ? p.sellingPrice
        : oldIt && oldIt.qty > 0
          ? Math.round(oldIt.subtotal / oldIt.qty)
          : 0;
      return {
        productId: it.productId,
        productName: p?.name || oldIt?.productName || "Menu",
        qty: it.qty,
        subtotal: Math.round(unitPrice * it.qty),
      };
    });
    target.customerName = body.customerName.trim();
    if (body.rawText !== undefined) target.rawText = body.rawText.trim();
    if (body.status) target.status = body.status;
    target.items = nextItems;
    target.totalAmount = nextItems.reduce((a, it) => a + it.subtotal, 0);
    addActivityLogInternal(db, "Edit Pesanan", target.customerName, "kasir");
    saveDb(db);
    return target as T;
  }

  if (ordMatch && method === "DELETE") {
    const id = ordMatch[1];
    const target = db.orders.find((o) => o.id === id);
    db.orders = db.orders.filter((o) => o.id !== id);
    if (target) {
      addActivityLogInternal(db, "Hapus Pesanan", target.customerName, "kasir");
    }
    saveDb(db);
    return undefined as T;
  }

  // --- PURCHASES ---
  if (path === "/purchases" && method === "GET") {
    return db.purchases as T;
  }

  if (path === "/purchases" && method === "POST") {
    const body = parseJsonBody<{
      sourceType?: "receipt_photo" | "voice_note" | "manual";
      rawTranscript?: string;
      items: { ingredientId: string; qty: number; unitPrice: number }[];
    }>(init);
    const purchase = applyPurchaseItems(
      db,
      body.sourceType || "manual",
      body.rawTranscript || "Belanja pasar",
      body.items || []
    );
    saveDb(db);
    return purchase as T;
  }

  const purMatch = path.match(/^\/purchases\/([^/]+)$/);
  if (purMatch && method === "PATCH") {
    const id = purMatch[1];
    const body = parseJsonBody<{
      rawTranscript: string;
      items: { ingredientId: string; qty: number; unitPrice: number }[];
    }>(init);
    const target = db.purchases.find((p) => p.id === id);
    if (!target) throw new MockApiError(404, "Nota pembelian tidak ditemukan");
    const ingMap = new Map(db.ingredients.map((i) => [i.id, i]));
    const oldItemMap = new Map(target.items.map((it) => [it.ingredientId, it]));
    const nextItems: BackendPurchaseItem[] = body.items.map((it) => {
      const ing = ingMap.get(it.ingredientId);
      const oldIt = oldItemMap.get(it.ingredientId);
      const prevPrice = oldIt?.previousUnitPrice ?? ing?.lastUnitPrice ?? it.unitPrice;
      const priceDeltaPct =
        prevPrice > 0
          ? Math.round(((it.unitPrice - prevPrice) / prevPrice) * 1000) / 10
          : 0;
      if (ing && it.unitPrice > 0) {
        ing.lastUnitPrice = Math.round(it.unitPrice);
        ing.updatedAt = now;
      }
      return {
        ingredientId: it.ingredientId,
        ingredientName: ing?.name || oldIt?.ingredientName || "Bahan",
        unit: ing?.unit || oldIt?.unit || "gram",
        qty: it.qty,
        unitPrice: Math.round(it.unitPrice),
        previousUnitPrice: prevPrice,
        priceDeltaPct,
      };
    });
    target.rawTranscript = body.rawTranscript.trim();
    target.items = nextItems;
    target.totalSpent = nextItems.reduce(
      (a, it) => a + Math.round(it.unitPrice * it.qty),
      0
    );
    addActivityLogInternal(
      db,
      "Edit Nota Belanja",
      `${target.rawTranscript} · Rp ${target.totalSpent.toLocaleString("id-ID")}`,
      "belanja"
    );
    saveDb(db);
    return target as T;
  }

  if (purMatch && method === "DELETE") {
    const id = purMatch[1];
    db.purchases = db.purchases.filter((p) => p.id !== id);
    addActivityLogInternal(db, "Hapus Riwayat Belanja", `ID ${id}`, "belanja");
    saveDb(db);
    return undefined as T;
  }

  // --- AI ENDPOINTS ---
  if (path === "/ai/scan-purchase" && method === "POST") {
    let sourceType: "receipt_photo" | "voice_note" | "manual" = "voice_note";
    let transcript = "";
    if (typeof FormData !== "undefined" && init.body instanceof FormData) {
      const st = init.body.get("sourceType");
      if (st === "receipt_photo" || st === "voice_note" || st === "manual") {
        sourceType = st;
      }
      const tr = init.body.get("transcript");
      if (typeof tr === "string") {
        transcript = tr;
      }
    } else if (typeof init.body === "string") {
      const body = parseJsonBody<{ sourceType?: "receipt_photo" | "voice_note" | "manual"; transcript?: string }>(init);
      if (body.sourceType) sourceType = body.sourceType;
      if (body.transcript) transcript = body.transcript;
    }

    const extractedItems = parsePurchaseTranscript(
      transcript,
      sourceType,
      db.ingredients
    );
    const purchaseInputs: { ingredientId: string; qty: number; unitPrice: number }[] = [];

    for (const item of extractedItems) {
      let ing = db.ingredients.find(
        (i) => i.name.toLowerCase() === item.ingredientName.toLowerCase()
      );
      if (!ing) {
        ing = {
          id: nextId(db, "ing"),
          name: item.ingredientName,
          unit: item.unit,
          currentStock: 0,
          lastUnitPrice: item.newUnitPrice,
          minThreshold: 2,
          trend: "stabil",
          createdAt: now,
          updatedAt: now,
        };
        db.ingredients = [ing, ...db.ingredients];
      }
      purchaseInputs.push({
        ingredientId: ing.id,
        qty: item.qty,
        unitPrice: item.newUnitPrice,
      });
    }

    applyPurchaseItems(
      db,
      sourceType,
      transcript.trim() || "Scan AI Belanja Pasar",
      purchaseInputs
    );
    saveDb(db);
    return { extractedItems } as T;
  }

  if (path === "/ai/parse-orders" && method === "POST") {
    const body = parseJsonBody<{ rawText: string }>(init);
    const { orders, totalEstimatedModal } = parseWhatsappOrderText(
      db,
      body.rawText || ""
    );
    saveDb(db);
    const resp: BackendParseOrdersResponse = {
      parserMode: "demo-nlp-v1",
      parsedOrders: orders.map((o) => ({
        orderId: o.id,
        customerName: o.customerName,
        items: o.items,
        totalAmount: o.totalAmount,
      })),
      totalEstimatedModal,
    };
    return resp as T;
  }

  // --- ACTIVITY LOGS ---
  if (path === "/activity-logs" && method === "GET") {
    return db.activityLogs as T;
  }

  if (path === "/activity-logs" && method === "POST") {
    const body = parseJsonBody<{
      title: string;
      detail: string;
      type: ActivityLogType;
    }>(init);
    const created = addActivityLogInternal(
      db,
      body.title,
      body.detail,
      body.type || "sistem"
    );
    saveDb(db);
    return created as T;
  }

  const logMatch = path.match(/^\/activity-logs\/([^/]+)$/);
  if (logMatch && method === "DELETE") {
    const id = logMatch[1];
    db.activityLogs = db.activityLogs.filter((l) => l.id !== id);
    saveDb(db);
    return undefined as T;
  }

  // --- NOTIFICATIONS ---
  if (path === "/notifications" && method === "GET") {
    return db.notifications as T;
  }

  if (path === "/notifications" && method === "POST") {
    const body = parseJsonBody<{
      kind?: string;
      title: string;
      message: string;
      severity?: "info" | "warn" | "critical" | "success";
    }>(init);
    const created = pushNotificationInternal(db, {
      kind: body.kind || "system",
      entity: body.kind || "system",
      title: body.title,
      message: body.message,
      severity: body.severity || "info",
      invalidateKeys: [],
    });
    saveDb(db);
    return created as T;
  }

  if (path === "/notifications/read-all" && method === "PATCH") {
    db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
    saveDb(db);
    return undefined as T;
  }

  const notifMatch = path.match(/^\/notifications\/([^/]+)$/);
  if (notifMatch && method === "PATCH") {
    const id = notifMatch[1];
    const body = parseJsonBody<{ read?: boolean }>(init);
    const target = db.notifications.find((n) => n.id === id);
    if (target && body.read !== undefined) {
      target.read = body.read;
    }
    saveDb(db);
    return target as T;
  }

  if (notifMatch && method === "DELETE") {
    const id = notifMatch[1];
    db.notifications = db.notifications.filter((n) => n.id !== id);
    saveDb(db);
    return undefined as T;
  }

  // --- REMINDERS ---
  if (path === "/reminders" && method === "GET") {
    return db.reminders as T;
  }

  if (path === "/reminders" && method === "POST") {
    const body = parseJsonBody<{
      title: string;
      time: string;
      repeat?: "harian" | "mingguan" | "sekali";
      targetRoute?: "/belanja" | "/kasir" | "/stok" | "/scan" | "/laporan";
      active?: boolean;
    }>(init);
    const created: BackendReminder = {
      id: nextId(db, "rem"),
      title: body.title.trim(),
      time: body.time || "05:30",
      repeat: body.repeat || "harian",
      targetRoute: body.targetRoute || "/belanja",
      active: body.active ?? true,
      createdAt: now,
    };
    db.reminders = [...db.reminders, created];
    addActivityLogInternal(
      db,
      "Tambah Pengingat Dapur",
      `${created.title} (${created.time})`,
      "sistem"
    );
    saveDb(db);
    return created as T;
  }

  const remTriggerMatch = path.match(/^\/reminders\/([^/]+)\/trigger$/);
  if (remTriggerMatch && method === "POST") {
    const id = remTriggerMatch[1];
    const target = db.reminders.find((r) => r.id === id);
    if (!target) throw new MockApiError(404, "Pengingat tidak ditemukan");
    const today = new Date().toISOString().slice(0, 10);
    target.lastTriggeredDate = today;
    pushNotificationInternal(db, {
      kind: "reminder",
      entity: "reminder",
      title: `Pengingat: ${target.title}`,
      message: `Jadwal pukul ${target.time} (${target.repeat}) siap dijalankan.`,
      severity: "info",
      invalidateKeys: ["reminders"],
    });
    saveDb(db);
    return { triggered: true, reminder: target } as T;
  }

  const remMatch = path.match(/^\/reminders\/([^/]+)$/);
  if (remMatch && method === "PATCH") {
    const id = remMatch[1];
    const body = parseJsonBody<Partial<BackendReminder>>(init);
    const target = db.reminders.find((r) => r.id === id);
    if (!target) throw new MockApiError(404, "Pengingat tidak ditemukan");
    Object.assign(target, body);
    saveDb(db);
    return target as T;
  }

  if (remMatch && method === "DELETE") {
    const id = remMatch[1];
    db.reminders = db.reminders.filter((r) => r.id !== id);
    saveDb(db);
    return undefined as T;
  }

  // --- WEB PUSH ---
  if (path === "/push/vapid-public-key" && method === "GET") {
    return { publicKey: "" } as T;
  }

  if (path === "/push/subscribe" && method === "POST") {
    return { ok: true } as T;
  }

  throw new MockApiError(404, `Endpoint demo tidak ditemukan: ${method} ${path}`);
}
