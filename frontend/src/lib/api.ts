import type {
  ActivityLogItem,
  ActivityLogType,
  AuthUserProfile,
  MasterIngredient,
  MenuItem,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  PurchaseRecord,
  SaleRecord,
  ShoppingItem,
  StockItem,
  StoreProfile,
  SupplierItem,
} from "@/types/pawonai";
import { enqueueOfflineMutation } from "./offlineQueue";
import { handleMockApiRequest, isDemoMode, MockApiError } from "./mockBackend";

export function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) {
    return "";
  }
  return configured.replace(/\/+$/, "");
}

export const AUTH_TOKEN_KEY = "pawon_token";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const ls = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (ls) return ls;
    const match = document.cookie.match(/(?:^|;\s*)pawon_token=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      document.cookie = `${AUTH_TOKEN_KEY}=${encodeURIComponent(token)}; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax`;
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      document.cookie = `${AUTH_TOKEN_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
    }
  } catch {
    // ignore storage restriction
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (isDemoMode()) {
    try {
      return await handleMockApiRequest<T>(path, init);
    } catch (err) {
      if (err instanceof MockApiError) {
        if (err.status === 401 && !path.startsWith("/auth/login")) {
          setAuthToken(null);
        }
        throw new ApiError(err.status, err.message);
      }
      throw err;
    }
  }

  const token = getAuthToken();
  const headers = new Headers(init.headers);
  const method = (init.method || "GET").toUpperCase();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const isQueueableMutation =
    typeof window !== "undefined" &&
    ["POST", "PATCH", "PUT", "DELETE"].includes(method) &&
    !path.startsWith("/auth/") &&
    !path.startsWith("/ai/") &&
    !path.startsWith("/push/") &&
    !(init.body instanceof FormData);

  if (isQueueableMutation && !headers.has("Idempotency-Key") && typeof crypto !== "undefined" && "randomUUID" in crypto) {
    headers.set("Idempotency-Key", crypto.randomUUID());
  }

  const queueAndReturnFallback = async (): Promise<T> => {
    const plainHeaders: Record<string, string> = {};
    headers.forEach((v, k) => {
      plainHeaders[k] = v;
    });
    const bodyText = typeof init.body === "string" ? init.body : null;
    await enqueueOfflineMutation({
      url: `/api/v1/pawon${path}`,
      method: method as "POST" | "PATCH" | "PUT" | "DELETE",
      headers: plainHeaders,
      body: bodyText,
      label: `${method} ${path}`,
    });
    if (bodyText) {
      try {
        const parsed = JSON.parse(bodyText) as Record<string, unknown>;
        return {
          id: `offline-${Date.now()}`,
          ...parsed,
          createdAt: new Date().toISOString(),
          _offlineQueued: true,
        } as T;
      } catch {
        // ignore JSON parse error
      }
    }
    return { _offlineQueued: true } as T;
  };

  if (isQueueableMutation && typeof navigator !== "undefined" && !navigator.onLine) {
    return queueAndReturnFallback();
  }

  let res: Response;
  try {
    res = await fetch(`/api/v1/pawon${path}`, {
      ...init,
      headers,
      credentials: "same-origin",
    });
  } catch (err) {
    if (isQueueableMutation) {
      return queueAndReturnFallback();
    }
    throw err;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || (json && json.success === false)) {
    const msg = json?.error || `Permintaan gagal (${res.status})`;
    if (res.status === 401 && !path.startsWith("/auth/login")) {
      setAuthToken(null);
    }
    throw new ApiError(res.status, msg);
  }

  if (json && "data" in json) {
    return json.data as T;
  }
  return json as unknown as T;
}

// ============================================================================
// Backend DTOs
// ============================================================================

export interface BackendStoreProfile {
  name: string;
  owner: string;
  location: string;
  market: string;
  targetMargin: number;
  updatedAt: string;
}

export interface BackendCategory {
  id: string;
  name: string;
  createdAt: string;
}

export interface BackendSupplier {
  id: string;
  name: string;
  category: string;
  market: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendIngredient {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  lastUnitPrice: number;
  minThreshold: number;
  trend: "naik" | "stabil" | "turun";
  createdAt: string;
  updatedAt: string;
}

export interface BackendRecipeItem {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qtyPerUnit: number;
  unitPrice: number;
}

export interface BackendProduct {
  id: string;
  name: string;
  category: string;
  sellingPrice: number;
  unit: string;
  hpp: number;
  marginPct: number;
  recipeItems: BackendRecipeItem[];
  createdAt: string;
}

export interface BackendShoppingItem {
  id: string;
  name: string;
  qty: string;
  estimatedCost: number;
  supplier: string;
  checked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackendSaleLineItem {
  productId: string;
  productName: string;
  qty: number;
  sellPrice: number;
  hpp: number;
}

export interface BackendSale {
  id: string;
  items: BackendSaleLineItem[];
  totalRevenue: number;
  totalHpp: number;
  totalProfit: number;
  note: string;
  source: "pos" | "ai-chat";
  createdAt: string;
}

export interface BackendActivityLog {
  id: string;
  title: string;
  detail: string;
  type: ActivityLogType;
  createdAt: string;
}

export interface BackendUser {
  id: string;
  phone: string;
  fullName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export interface BackendAuthSession {
  token: string;
  expiresAt: string;
  user: BackendUser;
  storeProfile: BackendStoreProfile;
}

export interface BackendAuthMe {
  user: BackendUser;
  storeProfile: BackendStoreProfile;
}

export interface BackendOrderItem {
  productId: string;
  productName: string;
  qty: number;
  subtotal: number;
}

export interface BackendOrder {
  id: string;
  customerName: string;
  rawText: string;
  totalAmount: number;
  status: OrderStatus;
  items: BackendOrderItem[];
  createdAt: string;
}

export interface BackendParseOrdersResponse {
  parserMode: string;
  parsedOrders: {
    orderId: string;
    customerName: string;
    items: BackendOrderItem[];
    totalAmount: number;
  }[];
  totalEstimatedModal: number;
}

export interface BackendPurchaseItem {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  previousUnitPrice: number;
  priceDeltaPct: number;
}

export interface BackendNotification {
  id: string;
  kind: string;
  title: string;
  message: string;
  severity: "info" | "warn" | "critical" | "success";
  read: boolean;
  createdAt: string;
}

export interface RealtimeWsEvent {
  eventType: string;
  entity: string;
  title: string;
  message: string;
  severity: "info" | "warn" | "critical" | "success";
  notificationId?: string | null;
  invalidateKeys: string[];
  createdAt: string;
}

export function getPawonWsUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL?.trim();
  const token = getAuthToken();
  const suffix = token ? `?token=${encodeURIComponent(token)}` : "";
  if (explicit) {
    return `${explicit.replace(/\/$/, "")}${suffix}`;
  }

  const apiEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (apiEnv && /^https?:\/\//i.test(apiEnv)) {
    const wsBase = apiEnv.replace(/^http/i, "ws").replace(/\/$/, "");
    return `${wsBase}/api/v1/pawon/ws${suffix}`;
  }

  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const devPorts = new Set(["3000", "3001", "3005"]);
    const host = devPorts.has(window.location.port)
      ? `${window.location.hostname}:8080`
      : window.location.host;
    return `${proto}//${host}/api/v1/pawon/ws${suffix}`;
  }

  return `ws://127.0.0.1:8080/api/v1/pawon/ws${suffix}`;
}

export interface BackendReminder {
  id: string;
  title: string;
  time: string;
  repeat: "harian" | "mingguan" | "sekali";
  targetRoute: "/belanja" | "/kasir" | "/stok" | "/scan" | "/laporan";
  active: boolean;
  lastTriggeredDate?: string | null;
  createdAt: string;
}

export function mapReminder(r: BackendReminder): import("@/types/pawonai").ReminderItem {
  return {
    id: r.id,
    title: r.title,
    time: r.time,
    repeat: r.repeat,
    targetRoute: r.targetRoute,
    active: r.active,
    lastTriggeredDate: r.lastTriggeredDate ?? undefined,
  };
}

export function mapNotification(n: BackendNotification): NotificationItem {
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    time: formatRelativeTime(n.createdAt),
    read: n.read,
    kind: n.kind,
    severity: n.severity,
  };
}

export interface BackendPurchase {
  id: string;
  sourceType: "receipt_photo" | "voice_note" | "manual";
  rawTranscript: string;
  totalSpent: number;
  items: BackendPurchaseItem[];
  createdAt: string;
}

// ============================================================================
// Format & Mapper Helpers
// ============================================================================

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return "Baru saja";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function mapStoreProfile(p: BackendStoreProfile): StoreProfile {
  return {
    name: p.name,
    owner: p.owner,
    location: p.location,
    market: p.market,
    targetMargin: p.targetMargin,
  };
}

export function mapIngredientToMaster(i: BackendIngredient): MasterIngredient {
  return {
    id: i.id,
    name: i.name,
    unit: i.unit,
    pricePerUnit: i.lastUnitPrice,
    trend: i.trend,
  };
}

export function mapIngredientToStock(i: BackendIngredient): StockItem {
  return {
    id: i.id,
    name: i.name,
    qtyNum: i.currentStock,
    unit: i.unit,
    minThreshold: i.minThreshold,
  };
}

export function mapProductToMenu(p: BackendProduct): MenuItem {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    hpp: p.hpp,
    sellPrice: p.sellingPrice,
    ingredients: p.recipeItems.map((r) => ({
      item: r.ingredientName,
      qty: `${r.qtyPerUnit} ${r.unit}`,
      cost: Math.round(r.qtyPerUnit * r.unitPrice),
    })),
  };
}

export function mapSupplier(s: BackendSupplier): SupplierItem {
  return {
    id: s.id,
    name: s.name,
    category: s.category,
    market: s.market,
    phone: s.phone,
  };
}

export function mapShoppingItem(s: BackendShoppingItem): ShoppingItem {
  return {
    id: s.id,
    name: s.name,
    qty: s.qty,
    estimatedCost: s.estimatedCost,
    supplier: s.supplier,
    checked: s.checked,
  };
}

export function mapSaleRecord(s: BackendSale): SaleRecord {
  return {
    id: s.id,
    items: s.items.map((it) => ({
      menuId: it.productId,
      menuName: it.productName,
      qty: it.qty,
      sellPrice: it.sellPrice,
      hpp: it.hpp,
    })),
    totalRevenue: s.totalRevenue,
    totalHpp: s.totalHpp,
    totalProfit: s.totalProfit,
    note: s.note || undefined,
    source: s.source,
    time: formatRelativeTime(s.createdAt),
    createdAt: s.createdAt,
  };
}

export function mapActivityLog(l: BackendActivityLog): ActivityLogItem {
  return {
    id: l.id,
    title: l.title,
    detail: l.detail,
    time: formatRelativeTime(l.createdAt),
    type: l.type,
  };
}

export function mapOrderRecord(o: BackendOrder): OrderRecord {
  return {
    id: o.id,
    customerName: o.customerName,
    rawText: o.rawText,
    totalAmount: o.totalAmount,
    status: o.status,
    items: o.items,
    time: formatRelativeTime(o.createdAt),
  };
}

export function mapPurchaseRecord(p: BackendPurchase): PurchaseRecord {
  return {
    id: p.id,
    sourceType: p.sourceType,
    rawTranscript: p.rawTranscript,
    totalSpent: p.totalSpent,
    items: p.items,
    time: formatRelativeTime(p.createdAt),
  };
}

export function mapAuthUser(u: BackendUser): AuthUserProfile {
  return {
    id: u.id,
    phone: u.phone,
    fullName: u.fullName,
    role: u.role,
  };
}

export function parseQtyNumber(raw: string): { qty: number; unit: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^([0-9]+(?:[.,][0-9]+)?)\s*(.*)$/);
  if (!match) return { qty: 1, unit: "gram" };
  const num = Number(match[1].replace(",", "."));
  const unit = match[2].trim() || "gram";
  return {
    qty: Number.isFinite(num) && num > 0 ? num : 1,
    unit,
  };
}
