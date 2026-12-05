export type TabId = "home" | "dapur" | "scan" | "belanja" | "akun";

export type WsConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  kind?: string;
  severity?: "info" | "warn" | "critical" | "success";
}

export type MarginFilter = "all" | "safe" | "warn";

export type DapurViewMode = "menu" | "master";

export type ScanMode = "chat" | "nota";

export interface SaleLineItem {
  menuId: string;
  menuName: string;
  qty: number;
  sellPrice: number;
  hpp: number;
}

export interface SaleRecord {
  id: string;
  items: SaleLineItem[];
  totalRevenue: number;
  totalHpp: number;
  totalProfit: number;
  note?: string;
  source: "pos" | "ai-chat";
  time: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  time: string;
  repeat: "harian" | "mingguan" | "sekali";
  targetRoute: "/belanja" | "/kasir" | "/stok" | "/scan" | "/laporan";
  active: boolean;
  lastTriggeredDate?: string;
}

export interface StoreProfile {
  name: string;
  owner: string;
  location: string;
  market: string;
  targetMargin: number;
}

export interface MasterIngredient {
  id: string;
  name: string;
  unit: string;
  pricePerUnit: number;
  trend: "naik" | "stabil" | "turun";
}

export interface IngredientCost {
  item: string;
  qty: string;
  cost: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  hpp: number;
  sellPrice: number;
  ingredients: IngredientCost[];
}

export interface ShoppingItem {
  id: string;
  name: string;
  qty: string;
  estimatedCost: number;
  supplier: string;
  checked: boolean;
}

export interface StockItem {
  id: string;
  name: string;
  qtyNum: number;
  unit: string;
  minThreshold: number;
}

export interface SupplierItem {
  id: string;
  name: string;
  category: string;
  market: string;
  phone: string;
}

export type ActivityLogType =
  | "kasir"
  | "hpp"
  | "stok"
  | "belanja"
  | "supplier"
  | "sistem";

export interface ActivityLogItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  type: ActivityLogType;
}

export interface ActivityBadgeStyle {
  label: string;
  color: string;
  bg: string;
  border: string;
}

export const ACTIVITY_LOG_TYPES: ActivityLogType[] = [
  "kasir",
  "hpp",
  "stok",
  "belanja",
  "supplier",
  "sistem",
];

export const ACTIVITY_TYPE_META: Record<ActivityLogType, ActivityBadgeStyle> = {
  kasir: {
    label: "Kasir",
    color: "#047857",
    bg: "rgba(16, 185, 129, 0.14)",
    border: "rgba(16, 185, 129, 0.34)",
  },
  hpp: {
    label: "HPP",
    color: "#6d28d9",
    bg: "rgba(124, 58, 237, 0.12)",
    border: "rgba(124, 58, 237, 0.30)",
  },
  stok: {
    label: "Stok",
    color: "#b45309",
    bg: "rgba(245, 158, 11, 0.16)",
    border: "rgba(245, 158, 11, 0.36)",
  },
  belanja: {
    label: "Belanja",
    color: "#0369a1",
    bg: "rgba(14, 165, 233, 0.14)",
    border: "rgba(14, 165, 233, 0.34)",
  },
  supplier: {
    label: "Supplier",
    color: "#0f766e",
    bg: "rgba(20, 184, 166, 0.14)",
    border: "rgba(20, 184, 166, 0.34)",
  },
  sistem: {
    label: "Sistem",
    color: "#334155",
    bg: "rgba(100, 116, 139, 0.14)",
    border: "rgba(100, 116, 139, 0.30)",
  },
};

export function getActivityTypeMeta(type: string): ActivityBadgeStyle {
  return (
    ACTIVITY_TYPE_META[type as ActivityLogType] ?? ACTIVITY_TYPE_META.sistem
  );
}

const ACTION_RULES: { match: RegExp; badge: ActivityBadgeStyle }[] = [
  {
    match: /^hapus\b|dihapus/i,
    badge: {
      label: "Hapus",
      color: "#b91c1c",
      bg: "rgba(239, 68, 68, 0.12)",
      border: "rgba(239, 68, 68, 0.30)",
    },
  },
  {
    match: /^edit\b|^update\b|diperbarui/i,
    badge: {
      label: "Edit",
      color: "#1d4ed8",
      bg: "rgba(59, 130, 246, 0.12)",
      border: "rgba(59, 130, 246, 0.30)",
    },
  },
  {
    match: /^tambah\b|ditambahkan|disimpan|baru\b|masuk daftar/i,
    badge: {
      label: "Tambah",
      color: "#047857",
      bg: "rgba(16, 185, 129, 0.12)",
      border: "rgba(16, 185, 129, 0.30)",
    },
  },
  {
    match: /penjualan|selesai|dicatat|scan nota/i,
    badge: {
      label: "Transaksi",
      color: "#15803d",
      bg: "rgba(34, 197, 94, 0.13)",
      border: "rgba(34, 197, 94, 0.30)",
    },
  },
  {
    match: /menipis|peringatan|evaluasi/i,
    badge: {
      label: "Audit",
      color: "#b45309",
      bg: "rgba(245, 158, 11, 0.14)",
      border: "rgba(245, 158, 11, 0.32)",
    },
  },
  {
    match: /masuk akun|keluar akun|sinkronisasi/i,
    badge: {
      label: "Sesi",
      color: "#475569",
      bg: "rgba(100, 116, 139, 0.12)",
      border: "rgba(100, 116, 139, 0.28)",
    },
  },
];

export function getActivityActionMeta(title: string): ActivityBadgeStyle {
  for (const rule of ACTION_RULES) {
    if (rule.match.test(title)) return rule.badge;
  }
  return {
    label: "Info",
    color: "#475569",
    bg: "rgba(100, 116, 139, 0.11)",
    border: "rgba(100, 116, 139, 0.25)",
  };
}

export interface AiParsedItem {
  item: string;
  qty: string;
  price: number;
}

export type OrderStatus = "pending" | "confirmed" | "completed";

export interface OrderItemRecord {
  productId: string;
  productName: string;
  qty: number;
  subtotal: number;
}

export interface OrderRecord {
  id: string;
  customerName: string;
  rawText: string;
  totalAmount: number;
  status: OrderStatus;
  items: OrderItemRecord[];
  time: string;
}

export interface PurchaseItemRecord {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  previousUnitPrice: number;
  priceDeltaPct: number;
}

export interface PurchaseRecord {
  id: string;
  sourceType: "receipt_photo" | "voice_note" | "manual";
  rawTranscript: string;
  totalSpent: number;
  items: PurchaseItemRecord[];
  time: string;
}

export interface AuthUserProfile {
  id: string;
  phone: string;
  fullName: string;
  role: string;
}

export const formatRp = (n: number): string =>
  "Rp " + n.toLocaleString("id-ID");

export const calcMarginPercent = (hpp: number, sellPrice: number): number =>
  sellPrice > 0 ? Math.round(((sellPrice - hpp) / sellPrice) * 100) : 0;

export const estimateRestockCost = (
  stock: StockItem,
  masterIngredients: MasterIngredient[]
): { buyQty: number; estimatedCost: number } => {
  const buyQty = Math.max(2, Math.round(stock.minThreshold * 2 - stock.qtyNum));
  const ing = masterIngredients.find(
    (m) => m.name.toLowerCase() === stock.name.toLowerCase()
  );
  const estimatedCost =
    ing && ing.pricePerUnit > 0 ? Math.round(buyQty * ing.pricePerUnit) : 0;
  return { buyQty, estimatedCost };
};
