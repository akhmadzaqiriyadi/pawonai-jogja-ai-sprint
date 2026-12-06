"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  LiquidConfirmDialog,
  NotificationPermissionGate,
  showBrowserPopupNotification,
} from "@/components/molecules";
import { PawonChatOverlay } from "@/components/organisms/PawonChatOverlay";
import { LoginScreen } from "@/components/organisms/screens/LoginScreen";
import {
  PAWON_KEYS,
  type PushNotificationInput,
  type UpdateOrderInput,
  useActivityLogs,
  useAiInsights,
  useCategories,
  useDashboardSummary,
  useDemoClock,
  useIngredients,
  useMenus,
  useNotifications,
  useOrders,
  usePawonAuth,
  usePawonWebSocket,
  usePurchases,
  useReminders,
  useSales,
  useShopping,
  useStoreProfile,
  useSuppliers,
} from "@/hooks";
import type {
  BackendAiInsights,
  BackendDashboardSummary,
  BackendDemoClock,
  BackendParseOrdersResponse,
  RealtimeWsEvent,
} from "@/lib/api";
import { installGlobalButtonSpring } from "@/lib/animations";
import {
  flushOfflineMutations,
  listOfflineMutations,
  OFFLINE_QUEUE_EVENT,
} from "@/lib/offlineQueue";
import { ensureWebPushSubscribed } from "@/lib/webPush";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import {
  calcMarginPercent,
  type ActivityLogItem,
  type AuthUserProfile,
  type DapurViewMode,
  type MarginFilter,
  type MasterIngredient,
  type MenuItem,
  type NotificationItem,
  type OrderRecord,
  type OrderStatus,
  type PurchaseRecord,
  type ReminderItem,
  type SaleRecord,
  type ScanMode,
  type ShoppingItem,
  type StockItem,
  type StoreProfile,
  type SupplierItem,
  type WsConnectionStatus,
} from "@/types/pawonai";

interface PawonaiContextValue {
  dapurView: DapurViewMode;
  setDapurView: React.Dispatch<React.SetStateAction<DapurViewMode>>;
  scanMode: ScanMode;
  setScanMode: React.Dispatch<React.SetStateAction<ScanMode>>;
  marginFilter: MarginFilter;
  setMarginFilter: React.Dispatch<React.SetStateAction<MarginFilter>>;

  profile: StoreProfile;
  setProfile: React.Dispatch<React.SetStateAction<StoreProfile>>;
  menus: MenuItem[];
  setMenus: React.Dispatch<React.SetStateAction<MenuItem[]>>;
  categories: string[];
  addCategory: (name: string) => void;
  updateCategory: (oldName: string, newName: string) => void;
  deleteCategory: (name: string) => void;
  units: string[];
  addUnit: (name: string) => void;
  masterIngredients: MasterIngredient[];
  setMasterIngredients: React.Dispatch<React.SetStateAction<MasterIngredient[]>>;
  shopping: ShoppingItem[];
  setShopping: React.Dispatch<React.SetStateAction<ShoppingItem[]>>;
  stocks: StockItem[];
  setStocks: React.Dispatch<React.SetStateAction<StockItem[]>>;
  suppliers: SupplierItem[];
  setSuppliers: React.Dispatch<React.SetStateAction<SupplierItem[]>>;
  logs: ActivityLogItem[];
  setLogs: React.Dispatch<React.SetStateAction<ActivityLogItem[]>>;
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  pushNotification: (payload: PushNotificationInput) => Promise<void>;
  wsStatus: WsConnectionStatus;
  reminders: ReminderItem[];
  setReminders: React.Dispatch<React.SetStateAction<ReminderItem[]>>;
  addReminder: (
    title: string,
    time: string,
    repeat?: ReminderItem["repeat"],
    targetRoute?: ReminderItem["targetRoute"]
  ) => ReminderItem;
  triggerReminderNow: (id: string) => void;
  sales: SaleRecord[];
  setSales: React.Dispatch<React.SetStateAction<SaleRecord[]>>;

  recordSale: (
    lineInputs: { menuId: string; qty: number }[],
    source?: "pos" | "ai-chat",
    note?: string
  ) => SaleRecord | null;
  updateSale: (
    id: string,
    payload: { items: { productId: string; qty: number }[]; note: string }
  ) => Promise<void>;
  recordPurchaseFromAi: (
    items: { name: string; qtyNum: number; unit: string; totalPrice: number }[]
  ) => { updatedNames: string[]; priceAlerts: string[] };
  refreshPawonData: () => void;

  orders: OrderRecord[];
  parseOrdersFromAi: (rawText: string) => Promise<BackendParseOrdersResponse>;
  updateOrder: (id: string, payload: UpdateOrderInput) => Promise<void>;
  updateOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;

  purchases: PurchaseRecord[];
  updatePurchase: (
    id: string,
    payload: {
      rawTranscript: string;
      items: { ingredientId: string; qty: number; unitPrice: number }[];
    }
  ) => Promise<void>;
  deletePurchase: (id: string) => Promise<void>;

  authUser: AuthUserProfile | null;
  updateAuthProfile: (payload: {
    fullName?: string;
    currentPin?: string;
    newPin?: string;
  }) => Promise<void>;

  isLoggedIn: boolean;
  setIsLoggedIn: React.Dispatch<React.SetStateAction<boolean>>;

  toast: string | null;
  showToast: (msg: string) => void;
  requestConfirm: (
    title: string,
    message: string,
    confirmLabel: string,
    onConfirm: () => void
  ) => void;
  handleExportCsv: () => void;

  unreadCount: number;
  avgMargin: number;
  dailyRevenue: number;
  dailyNetProfit: number;
  dashboardSummary: BackendDashboardSummary | null;
  demoClock: BackendDemoClock | null;
  updateDemoClock: (demoTimeOverride: string | null) => Promise<void>;
  isUpdatingDemoClock: boolean;
  aiInsights: BackendAiInsights | null;
}

const PawonaiContext = createContext<PawonaiContextValue | null>(null);

export { PAWON_KEYS };

export function PawonaiProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const ui = usePawonUiStore();
  useEffect(() => installGlobalButtonSpring(), []);

  useEffect(() => {
    Promise.resolve().then(() => {
      ui.initClientState();
    });
    // Run once on mount for SSR/CSR hydration parity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { isLoggedIn, authUser, handleLogin, logout, updateAuthProfile } =
    usePawonAuth();

  useEffect(() => {
    if (!isLoggedIn || typeof window === "undefined") return;

    void ensureWebPushSubscribed();

    const syncPendingQueue = async () => {
      const pending = await listOfflineMutations();
      if (pending.length === 0 || !navigator.onLine) return;
      const { synced } = await flushOfflineMutations();
      if (synced > 0) {
        void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.all });
        ui.showToast(`Sinyal kembali · ${synced} transaksi offline disinkronkan`);
      }
    };

    void syncPendingQueue();

    const onOnline = () => {
      void syncPendingQueue();
    };
    const onQueueChanged = async () => {
      if (!navigator.onLine) {
        const pending = await listOfflineMutations();
        if (pending.length > 0) {
          ui.showToast(`Offline · ${pending.length} transaksi tersimpan di antrean`);
        }
      }
    };
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === "PAWON_OFFLINE_SYNCED") {
        void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.all });
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);
  const { profile, setProfile } = useStoreProfile(isLoggedIn);
  const { backendCategories, categories, addCategory, updateCategory, deleteCategory } =
    useCategories(isLoggedIn);
  const {
    backendIngredients,
    masterIngredients,
    stocks,
    setMasterIngredients,
    setStocks,
  } = useIngredients(isLoggedIn);
  const { menus, setMenus } = useMenus(isLoggedIn, backendIngredients, backendCategories);
  const { suppliers, setSuppliers } = useSuppliers(isLoggedIn);
  const { shopping, setShopping } = useShopping(isLoggedIn, suppliers);
  const { sales, setSales, recordSale, updateSale, dailyRevenue, dailyNetProfit } =
    useSales(isLoggedIn, menus);
  const { orders, parseOrdersFromAi, updateOrder, updateOrderStatus, deleteOrder } =
    useOrders(isLoggedIn, menus);
  const { purchases, updatePurchase, deletePurchase, recordPurchaseFromAi } = usePurchases(
    isLoggedIn,
    backendIngredients
  );
  const { logs, setLogs } = useActivityLogs(isLoggedIn);
  const { notifications, setNotifications, pushNotification, unreadCount } =
    useNotifications(isLoggedIn);
  const {
    reminders,
    setReminders,
    addReminder,
    triggerReminderNow,
  } = useReminders(isLoggedIn);
  const { dashboardSummary } = useDashboardSummary(isLoggedIn);
  const { demoClock, updateDemoClock, isUpdatingDemoClock } = useDemoClock(isLoggedIn);
  const { aiInsights } = useAiInsights(isLoggedIn);

  const handleRealtimeEvent = useCallback(
    (event: RealtimeWsEvent) => {
      if (event.eventType === "demo_reset") {
        if (typeof window !== "undefined") {
          window.localStorage.removeItem("pawon_ai_chat_v1");
          window.dispatchEvent(new Event("pawon-chat-reset"));
        }
        ui.showToast("Data demo & riwayat chat direset ke kondisi awal");
        return;
      }

      const target = event.entity || event.domain || event.eventType;
      const shouldNotify =
        target === "low_stock" ||
        target === "low_margin" ||
        target === "price_alert" ||
        target === "reminder" ||
        target === "reminders" ||
        target === "order" ||
        target === "orders" ||
        target === "notifications" ||
        target === "notification" ||
        target === "ai-proposals" ||
        target === "ai_proposal";

      if (shouldNotify && event.message) {
        const resolvedTitle =
          event.title ||
          (event.eventType === "ai_proposal"
            ? "Usulan Aksi PawonAI"
            : target === "reminders" || target === "reminder"
              ? "Pengingat Dapur PawonAI"
              : "Notifikasi PawonAI");
        ui.showToast(`${resolvedTitle}: ${event.message}`);
        void showBrowserPopupNotification(
          resolvedTitle,
          event.message,
          event.notificationId ?? target
        );
      }
    },
    [ui]
  );

  const wsStatus = usePawonWebSocket({
    enabled: isLoggedIn,
    onNotification: handleRealtimeEvent,
  });

  const computedAvgMargin = useMemo(
    () =>
      menus.length > 0
        ? Math.round(
            menus.reduce((acc, m) => acc + calcMarginPercent(m.hpp, m.sellPrice), 0) /
              menus.length
          )
        : 0,
    [menus]
  );

  const avgMargin = dashboardSummary
    ? Math.round(dashboardSummary.avgMarginPct)
    : computedAvgMargin;
  const resolvedDailyRevenue = dashboardSummary?.totalRevenue ?? dailyRevenue;
  const resolvedDailyNetProfit = dashboardSummary?.totalProfit ?? dailyNetProfit;

  const refreshPawonData = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.ingredients, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.products, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.logs, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.sales, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.orders, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.purchases, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.shopping, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.reminders, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.notifications, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.dashboardSummary, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.aiInsights, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.aiProposals, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: PAWON_KEYS.demoClock, refetchType: "active" });
    void queryClient.invalidateQueries({ queryKey: ["pawon", "analytics"], refetchType: "active" });
  }, [queryClient]);

  const handleExportCsv = useCallback(() => {
    const header = "Menu,Kategori,HPP,Harga Jual,Margin (%)\n";
    const rows = menus
      .map(
        (m) =>
          `"${m.name}","${m.category}",${m.hpp},${m.sellPrice},${calcMarginPercent(m.hpp, m.sellPrice)}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pawonai-laporan-sibakul.csv";
    a.click();
    URL.revokeObjectURL(url);
    ui.showToast("Laporan SiBakul CSV diunduh");
  }, [menus, ui]);

  const setIsLoggedIn: React.Dispatch<React.SetStateAction<boolean>> =
    useCallback(
      (val) => {
        const next = typeof val === "function" ? val(isLoggedIn) : val;
        if (!next) {
          logout();
        } else {
          ui.setHasSession(true);
        }
      },
      [isLoggedIn, logout, ui]
    );

  return (
    <PawonaiContext.Provider
      value={{
        dapurView: ui.dapurView,
        setDapurView: ui.setDapurView,
        scanMode: ui.scanMode,
        setScanMode: ui.setScanMode,
        marginFilter: ui.marginFilter,
        setMarginFilter: ui.setMarginFilter,
        profile,
        setProfile,
        menus,
        setMenus,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        units: ui.units,
        addUnit: ui.addUnit,
        masterIngredients,
        setMasterIngredients,
        shopping,
        setShopping,
        stocks,
        setStocks,
        suppliers,
        setSuppliers,
        logs,
        setLogs,
        notifications,
        setNotifications,
        pushNotification,
        wsStatus,
        reminders,
        setReminders,
        addReminder,
        triggerReminderNow,
        sales,
        setSales,
        recordSale,
        updateSale,
        recordPurchaseFromAi,
        refreshPawonData,
        orders,
        parseOrdersFromAi,
        updateOrder,
        updateOrderStatus,
        deleteOrder,
        purchases,
        updatePurchase,
        deletePurchase,
        authUser,
        updateAuthProfile,
        isLoggedIn,
        setIsLoggedIn,
        toast: ui.toast,
        showToast: ui.showToast,
        requestConfirm: ui.requestConfirm,
        handleExportCsv,
        unreadCount,
        avgMargin,
        dailyRevenue: resolvedDailyRevenue,
        dailyNetProfit: resolvedDailyNetProfit,
        dashboardSummary,
        demoClock,
        updateDemoClock,
        isUpdatingDemoClock,
        aiInsights,
      }}
    >
      {!ui.authChecked ? null : isLoggedIn ? (
        <>
          {children}
          <PawonChatOverlay />
          <NotificationPermissionGate enabled={isLoggedIn} />
        </>
      ) : (
        <LoginScreen defaultStoreName={profile.name} onLogin={handleLogin} />
      )}
      <LiquidConfirmDialog
        open={Boolean(ui.confirmDialog)}
        title={ui.confirmDialog?.title || ""}
        message={ui.confirmDialog?.message || ""}
        confirmLabel={ui.confirmDialog?.confirmLabel || "Hapus"}
        onCancel={ui.closeConfirm}
        onConfirm={() => {
          ui.confirmDialog?.onConfirm();
          ui.closeConfirm();
        }}
      />
    </PawonaiContext.Provider>
  );
}

export function usePawonai() {
  const ctx = useContext(PawonaiContext);
  if (!ctx) {
    throw new Error("usePawonai must be used inside PawonaiProvider");
  }
  return ctx;
}
