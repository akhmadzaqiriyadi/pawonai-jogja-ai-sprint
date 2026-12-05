"use client";

import { create } from "zustand";
import { getAuthToken } from "@/lib/api";
import type {
  DapurViewMode,
  MarginFilter,
  NotificationItem,
  ReminderItem,
  ScanMode,
} from "@/types/pawonai";

const DEFAULT_UNITS = [
  "kg",
  "gr",
  "ons",
  "liter",
  "ml",
  "butir",
  "ekor",
  "ikat",
  "lembar",
  "pak",
  "bungkus",
  "porsi",
  "box",
  "gelas",
  "buah",
];

const REMINDERS_STORAGE_KEY = "pawon_reminders_v1";
const UNITS_STORAGE_KEY = "pawon_units_v1";

const DEFAULT_REMINDERS: ReminderItem[] = [
  {
    id: "rem-default-pagi",
    title: "Cek Stok & Belanja Pasar Beringharjo",
    time: "05:30",
    repeat: "harian",
    targetRoute: "/belanja",
    active: true,
  },
  {
    id: "rem-default-malam",
    title: "Tutup Kasir & Cek Laba Harian",
    time: "20:30",
    repeat: "harian",
    targetRoute: "/laporan",
    active: true,
  },
];

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

type StateUpdater<T> = T | ((prev: T) => T);

function resolveUpdater<T>(updater: StateUpdater<T>, prev: T): T {
  return typeof updater === "function"
    ? (updater as (current: T) => T)(prev)
    : updater;
}

function saveRemindersToStorage(reminders: ReminderItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
  } catch {
    // ignore storage quota errors
  }
}

function saveUnitsToStorage(units: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch {
    // ignore storage quota errors
  }
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

interface PawonUiState {
  dapurView: DapurViewMode;
  scanMode: ScanMode;
  marginFilter: MarginFilter;
  kasirView: "pos" | "orders";
  belanjaView: "list" | "history";
  units: string[];
  readNotifIds: Set<string>;
  dismissedNotifIds: Set<string>;
  customNotifications: NotificationItem[];
  reminders: ReminderItem[];
  remindersHydrated: boolean;
  authChecked: boolean;
  hasSession: boolean;
  chatOpen: boolean;
  toast: string | null;
  confirmDialog: ConfirmState | null;

  setDapurView: (updater: StateUpdater<DapurViewMode>) => void;
  setScanMode: (updater: StateUpdater<ScanMode>) => void;
  setMarginFilter: (updater: StateUpdater<MarginFilter>) => void;
  setKasirView: (updater: StateUpdater<"pos" | "orders">) => void;
  setBelanjaView: (updater: StateUpdater<"list" | "history">) => void;
  addUnit: (name: string) => void;
  setReadNotifIds: (next: Set<string>) => void;
  setDismissedNotifIds: (next: Set<string>) => void;
  setCustomNotifications: (next: NotificationItem[]) => void;
  setReminders: (updater: StateUpdater<ReminderItem[]>) => void;
  addReminder: (
    title: string,
    time: string,
    repeat?: ReminderItem["repeat"],
    targetRoute?: ReminderItem["targetRoute"]
  ) => ReminderItem;
  triggerReminderNow: (id: string) => void;
  initClientState: () => void;
  setHasSession: (next: boolean) => void;
  openChat: () => void;
  closeChat: () => void;
  showToast: (msg: string) => void;
  requestConfirm: (
    title: string,
    message: string,
    confirmLabel: string,
    onConfirm: () => void
  ) => void;
  closeConfirm: () => void;
}

export const usePawonUiStore = create<PawonUiState>((set, get) => ({
  dapurView: "menu",
  scanMode: "chat",
  marginFilter: "all",
  kasirView: "pos",
  belanjaView: "list",
  units: DEFAULT_UNITS,
  readNotifIds: new Set(),
  dismissedNotifIds: new Set(),
  customNotifications: [],
  reminders: [],
  remindersHydrated: false,
  authChecked: false,
  hasSession: false,
  chatOpen: false,
  toast: null,
  confirmDialog: null,

  setDapurView: (updater) =>
    set((s) => ({ dapurView: resolveUpdater(updater, s.dapurView) })),
  setScanMode: (updater) =>
    set((s) => ({ scanMode: resolveUpdater(updater, s.scanMode) })),
  setMarginFilter: (updater) =>
    set((s) => ({ marginFilter: resolveUpdater(updater, s.marginFilter) })),
  setKasirView: (updater) =>
    set((s) => ({ kasirView: resolveUpdater(updater, s.kasirView) })),
  setBelanjaView: (updater) =>
    set((s) => ({ belanjaView: resolveUpdater(updater, s.belanjaView) })),

  addUnit: (name) => {
    const clean = name.trim().toLowerCase();
    if (!clean) return;
    set((s) => {
      const next = s.units.includes(clean) ? s.units : [...s.units, clean];
      saveUnitsToStorage(next);
      return { units: next };
    });
    get().showToast(`Satuan "${clean}" ditambahkan`);
  },

  setReadNotifIds: (next) => set({ readNotifIds: next }),
  setDismissedNotifIds: (next) => set({ dismissedNotifIds: next }),
  setCustomNotifications: (next) => set({ customNotifications: next }),

  setReminders: (updater) =>
    set((s) => {
      const next = resolveUpdater(updater, s.reminders);
      if (s.remindersHydrated) saveRemindersToStorage(next);
      return { reminders: next };
    }),

  addReminder: (title, time, repeat = "harian", targetRoute = "/belanja") => {
    const newRem: ReminderItem = {
      id: "rem-" + Date.now(),
      title,
      time,
      repeat,
      targetRoute,
      active: true,
    };
    get().setReminders((prev) => [newRem, ...prev]);
    return newRem;
  },

  triggerReminderNow: (id) => {
    const rem = get().reminders.find((r) => r.id === id);
    if (!rem) return;
    const today = new Date().toISOString().slice(0, 10);
    get().setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, lastTriggeredDate: today } : r))
    );
    get().showToast(`Pengingat: ${rem.title}`);
  },

  initClientState: () => {
    const hasToken = Boolean(getAuthToken());
    let loadedReminders = DEFAULT_REMINDERS;
    let loadedUnits = DEFAULT_UNITS;
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as ReminderItem[];
          if (Array.isArray(parsed)) loadedReminders = parsed;
        }
      } catch {
        loadedReminders = DEFAULT_REMINDERS;
      }
      try {
        const rawUnits = window.localStorage.getItem(UNITS_STORAGE_KEY);
        if (rawUnits) {
          const parsedUnits = JSON.parse(rawUnits) as string[];
          if (Array.isArray(parsedUnits) && parsedUnits.length > 0) {
            const normalized = parsedUnits.map((u) =>
              u.trim().toLowerCase() === "gram" ? "gr" : u.trim()
            );
            loadedUnits = Array.from(new Set([...DEFAULT_UNITS, ...normalized]));
          }
        }
      } catch {
        loadedUnits = DEFAULT_UNITS;
      }
    }
    set({
      hasSession: hasToken,
      authChecked: true,
      reminders: loadedReminders,
      units: loadedUnits,
      remindersHydrated: true,
    });
  },

  setHasSession: (hasSession) => set({ hasSession }),
  openChat: () => set({ chatOpen: true }),
  closeChat: () => set({ chatOpen: false }),

  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => {
      set({ toast: null });
      toastTimer = null;
    }, 2600);
  },

  requestConfirm: (title, message, confirmLabel, onConfirm) =>
    set({ confirmDialog: { title, message, confirmLabel, onConfirm } }),

  closeConfirm: () => set({ confirmDialog: null }),
}));
