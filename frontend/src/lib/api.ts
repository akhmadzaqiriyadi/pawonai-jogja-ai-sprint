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
  ReminderItem,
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

export interface ApiPaginatedResponse<T> {
  success?: boolean;
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  unreadCount?: number;
}

export interface BackendHealthResponse {
  success: boolean;
  service: string;
  status: string;
  database: string;
  redis: string;
  version: string;
  timestamp: string;
}

export async function fetchBackendHealth(): Promise<BackendHealthResponse> {
  if (isDemoMode()) {
    return {
      success: true,
      service: "pawon-ai-demo",
      status: "ok",
      database: "demo",
      redis: "demo",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
    };
  }
  const res = await fetch("/api/v1/health", { credentials: "same-origin" });
  const json = (await res.json().catch(() => null)) as BackendHealthResponse | null;
  if (!res.ok || !json) {
    throw new ApiError(res.status, "Gagal memeriksa status layanan backend");
  }
  return json;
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

  if (json && "data" in json && json.data !== undefined) {
    return json.data as T;
  }
  return json as unknown as T;
}

export async function apiFetchList<T>(path: string, init: RequestInit = {}): Promise<T[]> {
  const res = await apiFetch<T[] | ApiPaginatedResponse<T>>(path, init);
  if (Array.isArray(res)) {
    return res;
  }
  if (res && typeof res === "object" && Array.isArray(res.items)) {
    return res.items;
  }
  return [];
}

export async function apiFetchPage<T>(
  path: string,
  init: RequestInit = {}
): Promise<ApiPaginatedResponse<T>> {
  const res = await apiFetch<T[] | ApiPaginatedResponse<T>>(path, init);
  if (Array.isArray(res)) {
    return {
      items: res,
      total: res.length,
      page: 1,
      limit: res.length,
      totalPages: 1,
    };
  }
  return res;
}

// ============================================================================
// Backend DTOs (Aligned with Deployed OpenAPI 3.1.0 Spec)
// ============================================================================

export interface BackendStoreProfile {
  id?: string;
  storeName?: string;
  ownerName?: string;
  phone?: string;
  address?: string;
  targetMarginPct?: number;
  demoTimeOverride?: string | null;
  updatedAt: string;
  // Legacy mock-compatible aliases
  name?: string;
  owner?: string;
  location?: string;
  market?: string;
  targetMargin?: number;
}

export interface BackendCategory {
  id: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BackendSupplier {
  id: string;
  name: string;
  marketLocation?: string;
  phone: string;
  notes?: string;
  category?: string;
  market?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendIngredient {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  lastUnitPrice: number;
  previousUnitPrice?: number;
  priceDeltaPct?: number;
  minThreshold: number;
  isLowStock?: boolean;
  supplierId?: string | null;
  supplierName?: string | null;
  trend?: "naik" | "stabil" | "turun";
  createdAt: string;
  updatedAt: string;
}

export interface BackendRecipeItem {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qtyPerUnit: number;
  lastUnitPrice?: number;
  lineCost?: number;
  unitPrice?: number;
}

export interface BackendProduct {
  id: string;
  name: string;
  categoryId?: string | null;
  categoryName?: string | null;
  category?: string;
  sellingPrice: number;
  unit: string;
  hpp: number;
  marginAmount?: number;
  marginPct: number;
  recipes?: BackendRecipeItem[];
  recipeItems?: BackendRecipeItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface BackendShoppingItem {
  id: string;
  name: string;
  qtyAmount?: number;
  unit?: string;
  qty?: string;
  estimatedCost: number;
  supplierId?: string | null;
  supplierName?: string | null;
  supplier?: string;
  isChecked?: boolean;
  checked?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendSaleLineItem {
  id?: string;
  productId: string;
  productName: string;
  qty: number;
  unit?: string;
  unitPrice?: number;
  unitHpp?: number;
  sellPrice?: number;
  hpp?: number;
  subtotalRevenue?: number;
  subtotalHpp?: number;
  subtotalProfit?: number;
}

export interface BackendSale {
  id: string;
  items: BackendSaleLineItem[];
  totalRevenue: number;
  totalHpp: number;
  totalProfit: number;
  note: string;
  source?: "pos" | "ai-chat";
  createdAt: string;
  updatedAt?: string;
}

export interface BackendActivityLog {
  id: string;
  title: string;
  description?: string;
  detail?: string;
  activityType?: string;
  type?: ActivityLogType;
  actionLabel?: string;
  amountIdr?: number;
  createdAt: string;
}

export interface BackendUser {
  id: string;
  phone: string;
  fullName: string;
  role: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface BackendAuthSession {
  token: string;
  expiresAt: string;
  user: BackendUser;
  storeProfile?: BackendStoreProfile;
}

export interface BackendAuthMe {
  user: BackendUser;
  storeProfile?: BackendStoreProfile;
}

export interface BackendOrderItem {
  id?: string;
  productId: string;
  productName: string;
  qty: number;
  unit?: string;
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
  updatedAt?: string;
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
  id?: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  previousUnitPrice: number;
  priceDeltaPct: number;
}

export interface BackendPurchase {
  id: string;
  sourceType: "receipt_photo" | "voice_note" | "manual";
  rawTranscript: string;
  totalSpent: number;
  items: BackendPurchaseItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface BackendNotification {
  id: string;
  notifType?: string;
  kind?: string;
  title: string;
  message: string;
  severity?: "info" | "warn" | "critical" | "success";
  isRead?: boolean;
  read?: boolean;
  createdAt: string;
}

export interface RealtimeWsEvent {
  eventType: string;
  domain?: string;
  entity?: string;
  title?: string;
  message: string;
  severity?: "info" | "warn" | "critical" | "success";
  notificationId?: string | null;
  invalidateKeys: string[];
  createdAt?: string;
  timestamp?: string;
}

export interface BackendReminder {
  id: string;
  title: string;
  scheduleHhmm?: string;
  time?: string;
  frequency?: "harian" | "mingguan" | "sekali" | string;
  repeat?: "harian" | "mingguan" | "sekali";
  reminderType?: string;
  targetRoute?: "/belanja" | "/kasir" | "/stok" | "/scan" | "/laporan";
  isActive?: boolean;
  active?: boolean;
  lastTriggeredDate?: string | null;
  createdAt: string;
  updatedAt?: string;
}

// --- New Deployed Backend DTOs (Dashboard, Demo Clock, Analytics, AI) ---

export interface BackendDemoClock {
  demoTimeOverride?: string | null;
  effectiveTimeWib: string;
  period: string;
  greeting: string;
  isSimulated: boolean;
}

export interface BackendDashboardSummary {
  totalRevenue: number;
  totalHpp: number;
  totalProfit: number;
  avgMarginPct: number;
  salesCount: number;
  pendingOrdersCount: number;
  shoppingItemsCount: number;
  lowStockCount: number;
  lowStockIngredients: BackendIngredient[];
  demoClock: BackendDemoClock;
}

export interface BackendAiInsights {
  businessScore: number;
  bestMarginProduct?: string | null;
  estimatedRestockCost: number;
  lowMarginAlerts: string[];
  lowStockAlerts: string[];
  recommendation: string;
}

export interface BackendAnalyticsSummary {
  days: number;
  totalRevenue: number;
  totalHpp: number;
  totalProfit: number;
  avgMarginPct: number;
  foodCostRatioPct: number;
  foodCostStatus: string;
  targetMarginPct: number;
  salesCount: number;
  totalUnitsSold: number;
  ordersCount: number;
  totalPurchases: number;
}

export interface BackendDailyAnalyticsPoint {
  date: string;
  revenue: number;
  hpp: number;
  profit: number;
  purchasesSpent: number;
  salesCount: number;
}

export interface BackendCategoryAnalytics {
  categoryId?: string | null;
  categoryName: string;
  revenue: number;
  hpp: number;
  profit: number;
  unitsSold: number;
  marginPct: number;
  revenueSharePct: number;
}

export interface BackendMenuEngineeringItem {
  productId: string;
  productName: string;
  categoryName?: string | null;
  unitsSold: number;
  sellingPrice: number;
  hpp: number;
  contributionMargin: number;
  marginPct: number;
  foodCostPct: number;
  totalRevenue: number;
  totalProfit: number;
  quadrant: "star" | "plowhorse" | "puzzle" | "dog" | string;
  actionAdvice: string;
}

export interface BackendMenuEngineeringSummary {
  avgUnitsSold: number;
  avgContributionMargin: number;
  starCount: number;
  plowhorseCount: number;
  puzzleCount: number;
  dogCount: number;
}

export interface BackendAnalyticsReport {
  summary: BackendAnalyticsSummary;
  dailySeries: BackendDailyAnalyticsPoint[];
  categoryBreakdown: BackendCategoryAnalytics[];
  menuEngineering: BackendMenuEngineeringItem[];
  menuEngineeringSummary: BackendMenuEngineeringSummary;
  aiSummary: string;
  recommendations: string[];
}

export interface BackendRagCitation {
  id: string;
  title: string;
  category: string;
  sourceRef: string;
  snippet: string;
  score: number;
}

export interface BackendParsedAiItem {
  name: string;
  qty?: number;
  unit?: string;
  unitPrice?: number;
  totalPrice?: number;
  matchedId?: string | null;
}

export interface BackendAiProposal {
  id: string;
  intent: string;
  parserMode: string;
  confidence: number;
  transcript: string;
  summary: string;
  assistantReply: string;
  status: "pending" | "accepted" | "rejected" | "executed" | string;
  payloadJson?: unknown;
  executedEntityId?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface BackendAiCommandResponse {
  success: boolean;
  executed: boolean;
  proposal?: BackendAiProposal | null;
  intent: string;
  parserMode?: string;
  confidence?: number;
  normalizedTranscript?: string;
  summary?: string;
  assistantReply?: string;
  requiresConfirmation?: boolean;
  items?: BackendParsedAiItem[];
  customerName?: string | null;
  reminderTimeHhmm?: string | null;
  reminderFrequency?: string | null;
  citations?: BackendRagCitation[];
}

export interface BackendChatTurn {
  role: "user" | "assistant" | string;
  content: string;
}

export interface BackendCopilotPayload {
  message: string;
  autoExecute?: boolean;
  history?: BackendChatTurn[];
}

export interface BackendVoiceCommandPayload {
  transcript?: string | null;
  audioBase64?: string | null;
  mimeType?: string | null;
  autoExecute?: boolean;
}

export interface BackendScanReceiptPayload {
  imageBase64?: string | null;
  mimeType?: string | null;
  ocrHint?: string | null;
  autoExecute?: boolean;
}

export interface BackendAiFeedbackPayload {
  proposalId?: string | null;
  userMessage: string;
  aiReply: string;
  rating: "up" | "down" | string;
  correctionNote?: string | null;
}

export interface BackendAiFeedbackDto {
  id: string;
  proposalId?: string | null;
  userMessage: string;
  aiReply: string;
  rating: string;
  correctionNote?: string | null;
  createdAt: string;
}

export interface BackendPosCartItemInput {
  productId?: string | null;
  productName?: string | null;
  qty?: number | null;
}

export interface BackendPosSuggestPayload {
  cartItems?: BackendPosCartItemInput[];
  customerNote?: string | null;
  limit?: number | null;
}

export interface BackendPosSuggestionItem {
  productId: string;
  productName: string;
  categoryName?: string | null;
  sellingPrice: number;
  hpp: number;
  marginPct: number;
  coOccurrenceCount: number;
  bundleTag: string;
  reason: string;
  pitchScript: string;
  confidence: number;
}

export interface BackendPosSuggestResponse {
  success: boolean;
  parserMode: string;
  strategySummary: string;
  suggestions: BackendPosSuggestionItem[];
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

export function reminderTypeToRoute(
  reminderType?: string
): ReminderItem["targetRoute"] {
  switch ((reminderType || "").toLowerCase()) {
    case "kasir":
    case "jualan":
    case "penjualan":
      return "/kasir";
    case "stok":
      return "/stok";
    case "scan":
    case "nota":
      return "/scan";
    case "laporan":
      return "/laporan";
    default:
      return "/belanja";
  }
}

export function routeToReminderType(
  route?: ReminderItem["targetRoute"]
): string {
  switch (route) {
    case "/kasir":
      return "kasir";
    case "/stok":
      return "stok";
    case "/scan":
      return "scan";
    case "/laporan":
      return "laporan";
    default:
      return "belanja";
  }
}

export function dataUrlToBase64(
  dataUrl: string
): { base64: string; mimeType: string } | null {
  const trimmed = dataUrl.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return {
      mimeType: match[1] || "image/jpeg",
      base64: match[2],
    };
  }
  return {
    mimeType: "image/jpeg",
    base64: trimmed,
  };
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
    name: p.storeName ?? p.name ?? "PawonAI Warung Jogja",
    owner: p.ownerName ?? p.owner ?? "Bu Sari",
    location: p.address ?? p.location ?? "Yogyakarta",
    market: p.market ?? "Pasar Beringharjo",
    targetMargin: Math.round(p.targetMarginPct ?? p.targetMargin ?? 35),
  };
}

export function mapIngredientToMaster(i: BackendIngredient): MasterIngredient {
  const derivedTrend: "naik" | "stabil" | "turun" =
    i.trend ??
    ((i.priceDeltaPct ?? 0) > 1
      ? "naik"
      : (i.priceDeltaPct ?? 0) < -1
        ? "turun"
        : "stabil");
  return {
    id: i.id,
    name: i.name,
    unit: i.unit,
    pricePerUnit: i.lastUnitPrice,
    trend: derivedTrend,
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
  const recipeSource = p.recipes ?? p.recipeItems ?? [];
  return {
    id: p.id,
    name: p.name,
    category: p.categoryName || p.category || "Menu Utama",
    hpp: p.hpp,
    sellPrice: p.sellingPrice,
    ingredients: recipeSource.map((r) => {
      const unitPrice = r.lastUnitPrice ?? r.unitPrice ?? 0;
      const cost = r.lineCost ?? Math.round(r.qtyPerUnit * unitPrice);
      return {
        item: r.ingredientName,
        qty: `${r.qtyPerUnit} ${r.unit}`,
        cost,
      };
    }),
  };
}

export function mapSupplier(s: BackendSupplier): SupplierItem {
  return {
    id: s.id,
    name: s.name,
    category: s.notes || s.category || "Pasar Umum",
    market: s.marketLocation ?? s.market ?? "Pasar Beringharjo",
    phone: s.phone,
  };
}

export function mapShoppingItem(s: BackendShoppingItem): ShoppingItem {
  const qty =
    s.qty ??
    `${s.qtyAmount ?? 1}${s.unit ? ` ${s.unit}` : ""}`.trim();
  return {
    id: s.id,
    name: s.name,
    qty,
    estimatedCost: s.estimatedCost,
    supplier: s.supplierName || s.supplier || s.notes || "Pasar Umum",
    checked: s.isChecked ?? s.checked ?? false,
  };
}

export function mapSaleRecord(s: BackendSale): SaleRecord {
  return {
    id: s.id,
    items: s.items.map((it) => ({
      menuId: it.productId,
      menuName: it.productName,
      qty: it.qty,
      sellPrice: it.unitPrice ?? it.sellPrice ?? 0,
      hpp: it.unitHpp ?? it.hpp ?? 0,
    })),
    totalRevenue: s.totalRevenue,
    totalHpp: s.totalHpp,
    totalProfit: s.totalProfit,
    note: s.note || undefined,
    source: s.source ?? "pos",
    time: formatRelativeTime(s.createdAt),
    createdAt: s.createdAt,
  };
}

const VALID_LOG_TYPES = new Set<ActivityLogType>([
  "kasir",
  "hpp",
  "stok",
  "belanja",
  "supplier",
  "sistem",
]);

function normalizeActivityType(raw?: string): ActivityLogType {
  const lower = (raw || "sistem").toLowerCase();
  if (VALID_LOG_TYPES.has(lower as ActivityLogType)) {
    return lower as ActivityLogType;
  }
  if (lower.includes("jual") || lower.includes("order")) return "kasir";
  if (lower.includes("beli") || lower.includes("nota") || lower.includes("purchase")) {
    return "belanja";
  }
  if (lower.includes("produk") || lower.includes("menu") || lower.includes("margin")) {
    return "hpp";
  }
  return "sistem";
}

export function mapActivityLog(l: BackendActivityLog): ActivityLogItem {
  return {
    id: l.id,
    title: l.title,
    detail: l.description ?? l.detail ?? "",
    time: formatRelativeTime(l.createdAt),
    type: l.type ?? normalizeActivityType(l.activityType),
  };
}

export function mapOrderRecord(o: BackendOrder): OrderRecord {
  return {
    id: o.id,
    customerName: o.customerName,
    rawText: o.rawText,
    totalAmount: o.totalAmount,
    status: o.status,
    items: o.items.map((it) => ({
      productId: it.productId,
      productName: it.productName,
      qty: it.qty,
      subtotal: it.subtotal,
    })),
    time: formatRelativeTime(o.createdAt),
  };
}

export function mapPurchaseRecord(p: BackendPurchase): PurchaseRecord {
  return {
    id: p.id,
    sourceType: p.sourceType,
    rawTranscript: p.rawTranscript,
    totalSpent: p.totalSpent,
    items: p.items.map((it) => ({
      ingredientId: it.ingredientId,
      ingredientName: it.ingredientName,
      unit: it.unit,
      qty: it.qty,
      unitPrice: it.unitPrice,
      previousUnitPrice: it.previousUnitPrice,
      priceDeltaPct: it.priceDeltaPct,
    })),
    time: formatRelativeTime(p.createdAt),
  };
}

function deriveNotificationSeverity(
  notifType?: string
): "info" | "warn" | "critical" | "success" {
  const t = (notifType || "").toLowerCase();
  if (t.includes("critical") || t.includes("danger")) return "critical";
  if (t.includes("low_") || t.includes("warn") || t.includes("price")) return "warn";
  if (t.includes("sale") || t.includes("order") || t.includes("success")) {
    return "success";
  }
  return "info";
}

export function mapNotification(n: BackendNotification): NotificationItem {
  const kind = n.notifType ?? n.kind ?? "system";
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    time: formatRelativeTime(n.createdAt),
    read: n.isRead ?? n.read ?? false,
    kind,
    severity: n.severity ?? deriveNotificationSeverity(kind),
  };
}

export function mapReminder(r: BackendReminder): ReminderItem {
  const rawFreq = (r.frequency ?? r.repeat ?? "harian").toLowerCase();
  const repeat: ReminderItem["repeat"] =
    rawFreq === "mingguan" || rawFreq === "sekali" ? rawFreq : "harian";
  return {
    id: r.id,
    title: r.title,
    time: r.scheduleHhmm ?? r.time ?? "06:00",
    repeat,
    targetRoute: r.targetRoute ?? reminderTypeToRoute(r.reminderType),
    active: r.isActive ?? r.active ?? true,
    lastTriggeredDate: r.lastTriggeredDate ?? undefined,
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
