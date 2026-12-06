"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  AlertTriangleIcon,
  CameraIcon,
  CheckIcon,
  ChevronLeftIcon,
  LiquidButton,
  MicIcon,
  SendIcon,
  ShieldCheckIcon,
  XIcon,
  ZapIcon,
} from "@/components/atoms";
import { usePawonai } from "@/context/PawonaiContext";
import {
  useAiCopilot,
  useAiProposals,
  useCameraCapture,
  usePurchases,
  useVoiceRecognition,
} from "@/hooks";
import {
  dataUrlToBase64,
  type BackendAiCommandResponse,
  type BackendChatTurn,
  type BackendRagCitation,
} from "@/lib/api";
import { triggerSpringPress } from "@/lib/animations";
import { isDemoMode } from "@/lib/mockBackend";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import styles from "@/styles/pawonai.module.css";
import { calcMarginPercent, estimateRestockCost, formatRp } from "@/types/pawonai";

gsap.registerPlugin(useGSAP);

interface ChatAction {
  id: string;
  label: string;
  doneLabel?: string;
  run: () => void;
}

interface ChatBadge {
  label: string;
  tone?: "ok" | "warn" | "danger";
}

interface PendingConfirm {
  id: string;
  confirmLabel: string;
  onConfirm: () => ChatBadge[] | Promise<ChatBadge[]>;
  onReject?: () => void | Promise<void>;
}

const CHAT_STORAGE_KEY = "pawon_ai_chat_v1";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageUrl?: string;
  isNew?: boolean;
  isLoading?: boolean;
  userPrompt?: string;
  proposalId?: string;
  citations?: BackendRagCitation[];
  badges?: ChatBadge[];
  actions?: ChatAction[];
  pendingConfirm?: PendingConfirm;
}

const JAVA_NUMBERS: Record<string, number> = {
  siji: 1,
  setunggal: 1,
  loro: 2,
  rong: 2,
  kalih: 2,
  telu: 3,
  telung: 3,
  tiga: 3,
  papat: 4,
  patang: 4,
  lima: 5,
  limo: 5,
  limang: 5,
  enem: 6,
  nem: 6,
  pitu: 7,
  pitung: 7,
  wolu: 8,
  wolung: 8,
  songo: 9,
  sangang: 9,
  sepuluh: 10,
  selawe: 25,
  seket: 50,
};

const JAVA_ALIASES: [RegExp, string][] = [
  [/\bendog\b|\btelur\b/g, "telur bebek"],
  [/\blengo\b|\bminyak\b/g, "minyak goreng curah"],
  [/\bbrambang\b/g, "bawang merah brebes"],
  [/\bbawang\b/g, "bawang putih kating"],
  [/\blombok\b|\bcabai\b|\bcabe\b/g, "cabai merah keriting"],
  [/\bpitik\b/g, "ayam negeri potong"],
  [/\bgulo\b/g, "gula"],
  [/\besteh\b|\bes teh\b/g, "es teh"],
];

function normalizeJavanese(raw: string): string {
  let out = raw.toLowerCase();
  Object.entries(JAVA_NUMBERS).forEach(([word, num]) => {
    out = out.replace(new RegExp(`\\b${word}\\b`, "g"), String(num));
  });
  out = out.replace(/(\d+)\s*(ewu|rb|ribu)\b/g, (_, n) => String(Number(n) * 1000));
  out = out.replace(/(\d+)\s*k\b/g, (_, n) => String(Number(n) * 1000));
  JAVA_ALIASES.forEach(([regex, target]) => {
    out = out.replace(regex, target);
  });
  return out;
}

const DEFAULT_QUICK_PROMPTS = [
  "Stok apa yang menipis hari ini?",
  "Menu apa yang paling menguntungkan?",
  "Berapa standar food cost ratio UMKM?",
  "Ingatkan belanja bahan tiap jam 05:00",
];

function buildWelcomeMessage(owner: string): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    text:
      `Halo ${owner}! Aku asisten PawonAI. Bisa chat teks, pakai suara (ID / Jawa), atau kirim foto nota belanja—` +
      `langsung catat jualan, order WA, kulakan, potong stok otomatis, sampai cek margin menu.`,
    badges: [
      { label: "Chat & Suara (ID/Jawa)", tone: "ok" },
      { label: "Scan Foto Nota", tone: "ok" },
    ],
  };
}

let globalChatSeq = 0;
function createChatId(prefix: string): string {
  globalChatSeq += 1;
  return `${prefix}-${Date.now()}-${globalChatSeq}`;
}

interface TypewriterTextProps {
  text: string;
  animate: boolean;
  onProgress?: () => void;
}

function TypewriterText({ text, animate, onProgress }: TypewriterTextProps) {
  const [visibleLen, setVisibleLen] = useState<number>(() => (animate ? 0 : text.length));
  const onProgressRef = useRef(onProgress);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    if (!animate) {
      return;
    }
    const step = Math.max(2, Math.ceil(text.length / 45));
    const timer = setInterval(() => {
      setVisibleLen((prev) => {
        const next = Math.min(text.length, prev + step);
        onProgressRef.current?.();
        if (next >= text.length) {
          clearInterval(timer);
        }
        return next;
      });
    }, 20);
    return () => clearInterval(timer);
  }, [animate, text]);

  const displayed = animate ? text.slice(0, visibleLen) : text;
  const isTyping = animate && visibleLen < text.length;

  return (
    <>
      {displayed}
      {isTyping && <span className={styles.waCursorBlink} aria-hidden="true" />}
    </>
  );
}

interface AiCopilotChatProps {
  onBack?: () => void;
  overlayMode?: boolean;
}

export function AiCopilotChat({ onBack, overlayMode = false }: AiCopilotChatProps) {
  const router = useRouter();
  const closeChat = usePawonUiStore((s) => s.closeChat);
  const navigateTo = useCallback(
    (path: string) => {
      if (overlayMode) {
        closeChat();
      }
      router.push(path);
    },
    [closeChat, overlayMode, router]
  );
  const {
    profile,
    menus,
    stocks,
    masterIngredients,
    suppliers,
    setShopping,
    setMenus,
    recordSale,
    parseOrdersFromAi,
    recordPurchaseFromAi,
    refreshPawonData,
    addReminder,
    dailyRevenue,
    dailyNetProfit,
    showToast,
  } = usePawonai();
  const hasSession = usePawonUiStore((s) => s.hasSession);

  const quickPrompts = useMemo(() => {
    const m1 = menus[0]?.name;
    const m2 = menus[1]?.name;
    const lowIng =
      stocks.find((s) => s.qtyNum <= s.minThreshold)?.name ??
      masterIngredients[0]?.name;
    const dynamic: string[] = [];
    if (m1 && m2) {
      dynamic.push(`Payu ${m1} 2, ${m2} 1`);
    } else if (m1) {
      dynamic.push(`Payu ${m1} 2`);
    }
    if (m1) {
      dynamic.push(`Order Bu Ratna ${m1} 3`);
    }
    if (lowIng) {
      dynamic.push(`Tuku ${lowIng} 500 gr 25 ewu`);
    }
    return [...dynamic, ...DEFAULT_QUICK_PROMPTS].slice(0, 6);
  }, [menus, stocks, masterIngredients]);
  const { scanPurchase, isScanningPurchase } = usePurchases(hasSession, []);
  const {
    sendCopilot,
    sendVoiceCommand,
    scanReceipt,
    sendFeedback,
    isCopilotPending,
  } = useAiCopilot();
  const { pendingProposals, acceptProposal, rejectProposal } = useAiProposals(hasSession);
  const {
    cameraActive,
    cameraError,
    previewDataUrl: notaPreview,
    fileInputRef,
    videoRef,
    startCamera,
    stopCamera,
    capturePhoto,
    handleFileChange,
    clearPreview,
  } = useCameraCapture();

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const fallback = [buildWelcomeMessage(profile.owner)];
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Array<Pick<ChatMessage, "id" | "role" | "text" | "badges">>;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
    } catch {
      return fallback;
    }
  });
  const [input, setInput] = useState("");
  const [voiceLang, setVoiceLang] = useState<"id-ID" | "jv-ID">("id-ID");
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [trayDragY, setTrayDragY] = useState(0);
  const [autoAction, setAutoAction] = useState(false);
  const [busyConfirmId, setBusyConfirmId] = useState<string | null>(null);
  const [doneActions, setDoneActions] = useState<Record<string, boolean>>({});
  const [feedbackStates, setFeedbackStates] = useState<Record<string, "up" | "down">>({});
  const [confirmStates, setConfirmStates] = useState<
    Record<string, { status: "confirmed" | "cancelled"; badges?: ChatBadge[] }>
  >({});
  const screenRef = useRef<HTMLDivElement>(null);
  const exitingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const voicePrefixRef = useRef("");
  const lastVoiceTextRef = useRef("");
  const trayDragStartYRef = useRef<number | null>(null);
  const nextId = createChatId;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onReset = () => {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
      setMessages([buildWelcomeMessage(profile.owner)]);
      setConfirmStates({});
      setDoneActions({});
      setFeedbackStates({});
    };
    window.addEventListener("pawon-chat-reset", onReset);
    return () => window.removeEventListener("pawon-chat-reset", onReset);
  }, [profile.owner]);

  useGSAP(() => {
    if (overlayMode || !screenRef.current) return;
    gsap.fromTo(
      screenRef.current,
      { xPercent: 100 },
      { xPercent: 0, duration: 0.34, ease: "expo.out", force3D: true }
    );
  });

  const handleVoiceTranscript = useCallback((transcript: string) => {
    const prefix = voicePrefixRef.current.trim();
    const combined = prefix ? `${prefix} ${transcript}` : transcript;
    lastVoiceTextRef.current = combined;
    setInput(combined);
  }, []);

  const {
    isRecording,
    statusMessage: voiceStatus,
    toggleRecording,
    stopRecording,
  } = useVoiceRecognition(handleVoiceTranscript, {
    lang: voiceLang,
    onError: (msg) => showToast(msg),
    onFinish: () => {
      inputRef.current?.focus();
    },
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    if (typeof window !== "undefined") {
      try {
        const serializable = messages.slice(-40).map(({ id, role, text, badges }) => ({
          id,
          role,
          text,
          badges,
        }));
        window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(serializable));
      } catch {
        // ignore quota limits
      }
    }
  }, [messages]);

  useEffect(() => {
    if (!mediaMenuOpen && !cameraActive) return;
    const t = setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, 120);
    return () => clearTimeout(t);
  }, [mediaMenuOpen, cameraActive]);

  const closeMediaTray = useCallback(() => {
    if (cameraActive) stopCamera();
    setMediaMenuOpen(false);
    setTrayDragY(0);
    trayDragStartYRef.current = null;
  }, [cameraActive, stopCamera]);

  const handleToggleVoice = () => {
    if (mediaMenuOpen || cameraActive) {
      closeMediaTray();
    }
    if (!isRecording) {
      voicePrefixRef.current = input;
    }
    toggleRecording();
  };

  const handleToggleMedia = () => {
    if (cameraActive || mediaMenuOpen) {
      closeMediaTray();
      return;
    }
    setTrayDragY(0);
    setMediaMenuOpen(true);
  };

  const handleCapturePhoto = () => {
    capturePhoto();
    setMediaMenuOpen(false);
  };

  const handleMediaFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFileChange(e);
    if (e.target.files?.[0]) {
      setMediaMenuOpen(false);
    }
  };

  const buildLiveActionsForIntent = useCallback(
    (intent: string): ChatAction[] => {
      const lower = intent.toLowerCase();
      if (lower.includes("sale") || lower.includes("jual")) {
        return [
          { id: nextId("go-kasir"), label: "Buka Quick POS", run: () => navigateTo("/kasir") },
          { id: nextId("go-stok"), label: "Cek Sisa Stok", run: () => navigateTo("/stok") },
        ];
      }
      if (lower.includes("order") || lower.includes("pesanan")) {
        return [
          { id: nextId("go-orders"), label: "Buka Pesanan Masuk", run: () => navigateTo("/kasir") },
        ];
      }
      if (lower.includes("purchase") || lower.includes("kulakan") || lower.includes("receipt")) {
        return [
          { id: nextId("go-belanja"), label: "Lihat Riwayat Belanja", run: () => navigateTo("/belanja") },
          { id: nextId("go-dapur"), label: "Cek Margin Menu", run: () => navigateTo("/dapur") },
        ];
      }
      if (lower.includes("stock") || lower.includes("shop") || lower.includes("belanja")) {
        return [
          { id: nextId("go-belanja"), label: "Buka Daftar Belanja", run: () => navigateTo("/belanja") },
          { id: nextId("go-stok"), label: "Lihat Stok Dapur", run: () => navigateTo("/stok") },
        ];
      }
      if (lower.includes("reminder") || lower.includes("pengingat")) {
        return [
          { id: nextId("go-notif"), label: "Lihat Pengingat", run: () => navigateTo("/notifikasi") },
        ];
      }
      if (lower.includes("margin") || lower.includes("profit") || lower.includes("analytic") || lower.includes("report")) {
        return [
          { id: nextId("go-laporan"), label: "Buka Laporan Keuangan", run: () => navigateTo("/laporan") },
        ];
      }
      return [];
    },
    [navigateTo, nextId]
  );

  const mapLiveAiResponseToMessage = useCallback(
    (
      msgId: string,
      res: BackendAiCommandResponse,
      userPrompt: string
    ): ChatMessage => {
      const itemsText =
        res.items && res.items.length > 0 && !res.assistantReply?.includes("•")
          ? "\n" +
            res.items
              .map((it) => {
                const qtyStr = it.qty ? ` (${it.qty}${it.unit ? ` ${it.unit}` : ""})` : "";
                const priceStr = it.totalPrice ? ` — ${formatRp(it.totalPrice)}` : "";
                return `• ${it.name}${qtyStr}${priceStr}`;
              })
              .join("\n")
          : "";

      const text =
        (res.assistantReply || res.summary || "Permintaan diproses oleh PawonAI.") +
        itemsText;

      const badges: ChatBadge[] = [];
      if (res.executed) {
        badges.push({ label: "Tereksekusi Otomatis", tone: "ok" });
      } else if (res.proposal) {
        badges.push({ label: "Menunggu Konfirmasi", tone: "warn" });
      }

      const proposal = res.proposal;
      const pendingConfirm: PendingConfirm | undefined =
        !res.executed && proposal
          ? {
              id: proposal.id,
              confirmLabel: "Ya, Eksekusi",
              onConfirm: async () => {
                await acceptProposal(proposal.id);
                refreshPawonData();
                showToast("Aksi AI berhasil disimpan");
                return [
                  { label: "Tersimpan ke Database", tone: "ok" },
                  { label: "Stok & Log Diperbarui", tone: "ok" },
                ];
              },
              onReject: async () => {
                await rejectProposal(proposal.id);
              },
            }
          : undefined;

      return {
        id: msgId,
        role: "assistant",
        isNew: true,
        text,
        userPrompt,
        proposalId: proposal?.id,
        citations: res.citations,
        badges,
        actions: buildLiveActionsForIntent(res.intent || ""),
        pendingConfirm,
      };
    },
    [acceptProposal, buildLiveActionsForIntent, refreshPawonData, rejectProposal, showToast]
  );

  const processReceiptScan = async (previewUrl: string, captionText: string) => {
    const caption = captionText.trim();
    const promptText = caption || "Scan foto nota belanja pasar";
    const userMsg: ChatMessage = {
      id: nextId("u"),
      role: "user",
      imageUrl: previewUrl,
      text: promptText,
      isNew: true,
    };

    clearPreview();
    setInput("");
    setMediaMenuOpen(false);
    setMessages((prev) => [...prev, userMsg]);

    try {
      if (!isDemoMode()) {
        const loadingId = nextId("a-scan");
        setMessages((prev) => [
          ...prev,
          {
            id: loadingId,
            role: "assistant",
            isNew: true,
            isLoading: true,
            text: "Memindai nota belanja dengan AI...",
          },
        ]);

        const parsedImg = dataUrlToBase64(previewUrl);
        const res = await scanReceipt({
          imageBase64: parsedImg?.base64 ?? null,
          mimeType: parsedImg?.mimeType ?? null,
          ocrHint: promptText,
          autoExecute: autoAction,
        });

        if (res.executed) {
          refreshPawonData();
          showToast(`${res.items?.length ?? 0} item nota tersimpan ke Stok & Master Bahan`);
        }

        const aiMsg = mapLiveAiResponseToMessage(loadingId, res, promptText);
        setMessages((prev) =>
          prev.map((m) => (m.id === loadingId ? aiMsg : m))
        );
        return;
      }

      const formData = new FormData();
      formData.append("sourceType", "receipt_photo");
      formData.append("transcript", promptText);

      const blobRes = await fetch(previewUrl);
      const blob = await blobRes.blob();
      formData.append("file", blob, "nota-belanja.jpg");

      const data = await scanPurchase(formData);
      const mapped = data.extractedItems.map((it) => ({
        item: it.ingredientName,
        qty: `${it.qty} ${it.unit}`,
        price: Math.round(it.qty * it.newUnitPrice),
      }));
      const total = mapped.reduce((acc, row) => acc + row.price, 0);

      refreshPawonData();
      showToast(`${mapped.length} item nota tersimpan ke Stok & Master Bahan`);

      const reply: ChatMessage = {
        id: nextId("a"),
        role: "assistant",
        isNew: true,
        text:
          `Nota berhasil dipindai (${mapped.length} item):\n` +
          mapped
            .map((row) => `• ${row.item} (${row.qty}) — ${formatRp(row.price)}`)
            .join("\n") +
          `\nTotal belanja: ${formatRp(total)}`,
        badges: [
          { label: `${mapped.length} item tercatat`, tone: "ok" },
          { label: "Stok & HPP Diperbarui", tone: "ok" },
        ],
        actions: [
          {
            id: `act-nota-${Date.now()}`,
            label: "Lihat Riwayat Belanja",
            run: () => navigateTo("/belanja"),
          },
        ],
      };
      setMessages((prev) => [...prev, reply]);
    } catch {
      const errReply: ChatMessage = {
        id: nextId("a"),
        role: "assistant",
        isNew: true,
        text: "Maaf, gagal memindai foto nota. Coba unggah ulang foto yang lebih jelas.",
        badges: [{ label: "Gagal Scan Nota", tone: "danger" }],
      };
      setMessages((prev) => [
        ...prev.filter((m) => !m.isLoading),
        errReply,
      ]);
    }
  };

  const processUserMessage = (rawText: string) => {
    if (isRecording) {
      stopRecording();
    }
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const userMsg: ChatMessage = {
      id: nextId("u"),
      role: "user",
      text: trimmed,
    };

    if (!isDemoMode()) {
      const viaVoice =
        Boolean(lastVoiceTextRef.current) &&
        lastVoiceTextRef.current.trim() === trimmed;
      lastVoiceTextRef.current = "";

      const history: BackendChatTurn[] = messages
        .filter((m) => m.id !== "welcome" && !m.isLoading && m.text.trim().length > 0)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.text }));

      const loadingId = nextId("a-live");
      setMessages((prev) => [
        ...prev,
        { ...userMsg, isNew: true },
        {
          id: loadingId,
          role: "assistant",
          isNew: true,
          isLoading: true,
          text: "PawonAI sedang memikirkan jawaban...",
        },
      ]);
      setInput("");

      const reqPromise = viaVoice
        ? sendVoiceCommand({ transcript: trimmed, autoExecute: autoAction })
        : sendCopilot({ message: trimmed, autoExecute: autoAction, history });

      void reqPromise
        .then((res) => {
          if (res.executed) {
            refreshPawonData();
          }
          const aiMsg = mapLiveAiResponseToMessage(loadingId, res, trimmed);
          setMessages((prev) =>
            prev.map((m) => (m.id === loadingId ? aiMsg : m))
          );
        })
        .catch((err) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === loadingId
                ? {
                    ...m,
                    isLoading: false,
                    text: `Maaf, gagal menghubungi asisten AI: ${
                      err instanceof Error ? err.message : "Koneksi bermasalah"
                    }`,
                    badges: [{ label: "Gagal", tone: "danger" }],
                  }
                : m
            )
          );
        });
      return;
    }

    const norm = normalizeJavanese(trimmed);
    let reply: ChatMessage;

    // 0. Intent: Buat Pengingat Otomatis ("ingatkan", "elingke", "pengingat", "jadwal")
    if (/\b(ingatkan|elingke|pengingat|jadwal|alarm)\b/.test(norm)) {
      const timeMatch = norm.match(/jam\s*(\d{1,2})(?:[.:](\d{2}))?/);
      let hour = timeMatch ? Number(timeMatch[1]) : 5;
      const minute = timeMatch?.[2] ? Number(timeMatch[2]) : 0;
      if (/\b(bengi|malam|sore)\b/.test(norm) && hour < 12) {
        hour += 12;
      }
      const formattedTime = `${String(Math.min(23, hour)).padStart(2, "0")}:${String(
        Math.min(59, minute)
      ).padStart(2, "0")}`;
      const repeat = /\b(minggu|mingguan|seminggu)\b/.test(norm)
        ? "mingguan"
        : /\b(saben|setiap|tiap)\b/.test(norm)
          ? "harian"
          : "harian";
      const targetRoute = /\b(jual|kasir|payu|laku|tutup)\b/.test(norm) ? "/kasir" : "/belanja";
      const cleanTitle = trimmed
        .replace(/^(ingatkan|elingke|tolong ingatkan|buat pengingat)\s*/i, "")
        .trim() || "Pengingat Operasional PawonAI";

      if (autoAction) {
        addReminder(cleanTitle, formattedTime, repeat, targetRoute);
        reply = {
          id: nextId("a"),
          role: "assistant",
          text:
            `Sip! Pengingat otomatis udah dijadwalkan:\n` +
            `• "${cleanTitle}"\n` +
            `• Pukul ${formattedTime} WIB (${repeat})`,
          badges: [{ label: `Jadwal ${formattedTime}`, tone: "ok" }],
          actions: [
            {
              id: nextId("go-notif"),
              label: "Lihat & Tes Pengingat",
              run: () => navigateTo("/notifikasi"),
            },
          ],
        };
      } else {
        const confirmId = nextId("confirm-rem");
        reply = {
          id: nextId("a"),
          role: "assistant",
          text:
            `Rencana Pengingat Otomatis (belum aktif):\n` +
            `• Judul: ${cleanTitle}\n` +
            `• Jadwal: Pukul ${formattedTime} WIB (${repeat})\n\nApakah jadwal ini sudah benar?`,
          badges: [{ label: "Menunggu Konfirmasi", tone: "warn" }],
          pendingConfirm: {
            id: confirmId,
            confirmLabel: "Ya, Aktifkan Pengingat",
            onConfirm: () => {
              addReminder(cleanTitle, formattedTime, repeat, targetRoute);
              showToast(`Pengingat ${formattedTime} aktif`);
              return [{ label: `Jadwal ${formattedTime} Aktif`, tone: "ok" }];
            },
          },
        };
      }
    }
    // 0b. Intent: Catat Order Pelanggan ke Backend (/ai/parse-orders)
    else if (/\b(order|pesenan|pesen|pesan)\b/.test(norm) && !/\b(tuku|beli|kulakan|payu|laku|terjual)\b/.test(norm)) {
      if (autoAction) {
        const loadingId = nextId("a-ord");
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: loadingId,
            role: "assistant",
            text: "Memproses pesanan pelanggan ke Kasir Orders...",
            badges: [{ label: "Memproses AI Order", tone: "warn" }],
          },
        ]);
        setInput("");
        void parseOrdersFromAi(trimmed)
          .then((res) => {
            const count = res.parsedOrders.length;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === loadingId
                  ? {
                      ...m,
                      text:
                        count > 0
                          ? `Berhasil mencatat ${count} pesanan ke tab Pesanan Masuk:\n` +
                            res.parsedOrders
                              .map(
                                (o) =>
                                  `• ${o.customerName}: ${o.items.map((it) => `${it.productName} ×${it.qty}`).join(", ")} (${formatRp(o.totalAmount)})`
                              )
                              .join("\n")
                          : "Belum ketemu nama menu yang cocok untuk pesanan itu. Coba tulis misal: 'Order Bu Ratna Bakpia Keju 5'.",
                      badges:
                        count > 0
                          ? [
                              { label: `${count} Order Masuk`, tone: "ok" },
                            ]
                          : [{ label: "Menu Tidak Cocok", tone: "warn" }],
                      actions: [
                        {
                          id: nextId("go-orders"),
                          label: "Buka Pesanan Masuk",
                          run: () => navigateTo("/kasir"),
                        },
                      ],
                    }
                  : m
              )
            );
          })
          .catch((err) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === loadingId
                  ? {
                      ...m,
                      text: `Gagal memproses order: ${err instanceof Error ? err.message : "Error backend"}`,
                      badges: [{ label: "Gagal", tone: "danger" }],
                    }
                  : m
              )
            );
          });
        return;
      }

      const confirmId = nextId("confirm-ord");
      reply = {
        id: nextId("a"),
        role: "assistant",
        text:
          `Rencana Aksi (belum disimpan):\n` +
          `• Parse pesanan pelanggan "${trimmed}" ke daftar Pesanan Masuk (/kasir)\n\nLanjut simpan pesanan ini?`,
        badges: [{ label: "Menunggu Konfirmasi", tone: "warn" }],
        pendingConfirm: {
          id: confirmId,
          confirmLabel: "Ya, Simpan Pesanan",
          onConfirm: async () => {
            const res = await parseOrdersFromAi(trimmed);
            const count = res.parsedOrders.length;
            showToast(
              count > 0
                ? `${count} pesanan masuk disimpan`
                : "Tidak ada menu yang cocok ditemukan"
            );
            return count > 0
              ? [{ label: `${count} Order Disimpan`, tone: "ok" }]
              : [{ label: "Tidak Ada Match", tone: "warn" }];
          },
        },
        actions: [
          {
            id: nextId("go-orders"),
            label: "Buka Pesanan Masuk",
            run: () => navigateTo("/kasir"),
          },
        ],
      };
    }
    // 1. Intent: Catat Penjualan ("payu", "laku", "terjual", "jual", "kejuwal")
    else if (/\b(payu|laku|terjual|jual|kejuwal)\b/.test(norm) && !/\b(tuku|beli|kulakan)\b/.test(norm)) {
      const matchedLines: { menuId: string; menuName: string; qty: number }[] = [];
      menus.forEach((m) => {
        const tokens = m.name.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
        const firstTwo = tokens.slice(0, 2).join(" ");
        const keyHit =
          norm.includes(m.name.toLowerCase()) ||
          (firstTwo && norm.includes(firstTwo)) ||
          tokens.some((t) => norm.includes(t) && t !== "gula" && t !== "sapi");

        if (keyHit) {
          // Find quantity right after or right before the matched keyword
          const anchor = tokens.find((t) => norm.includes(t)) || m.name.toLowerCase();
          const afterMatch = norm.match(new RegExp(`${anchor}[^\\d]{0,16}(\\d+)`));
          const beforeMatch = norm.match(new RegExp(`(\\d+)\\s*(?:porsi|cup|biji|pcs)?\\s*[^\\d]{0,8}${anchor}`));
          const qty = afterMatch
            ? Number(afterMatch[1])
            : beforeMatch
              ? Number(beforeMatch[1])
              : 1;
          matchedLines.push({ menuId: m.id, menuName: m.name, qty: Math.max(1, qty) });
        }
      });

      if (matchedLines.length > 0) {
        const previewItems = matchedLines
          .map((l) => {
            const m = menus.find((x) => x.id === l.menuId);
            if (!m) return null;
            return { ...l, sellPrice: m.sellPrice, hpp: m.hpp };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        const estRev = previewItems.reduce((acc, i) => acc + i.sellPrice * i.qty, 0);
        const estProfit = previewItems.reduce(
          (acc, i) => acc + (i.sellPrice - i.hpp) * i.qty,
          0
        );

        if (autoAction) {
          const sale = recordSale(
            matchedLines.map((l) => ({ menuId: l.menuId, qty: l.qty })),
            "ai-chat",
            trimmed
          );
          if (sale) {
            reply = {
              id: nextId("a"),
              role: "assistant",
              text:
                `Siap! Penjualan udah dicatat otomatis:\n` +
                sale.items.map((i) => `• ${i.menuName} ×${i.qty} (${formatRp(i.sellPrice * i.qty)})`).join("\n") +
                `\n\nOmzet: ${formatRp(sale.totalRevenue)} | Profit Bersih: +${formatRp(sale.totalProfit)}. Stok bahan di dapur juga udah otomatis terpotong sesuai resep.`,
              badges: [
                { label: `Omzet +${formatRp(sale.totalRevenue)}`, tone: "ok" },
                { label: `Laba +${formatRp(sale.totalProfit)}`, tone: "ok" },
                { label: "Stok Terpotong", tone: "ok" },
              ],
              actions: [
                {
                  id: nextId("open-kasir"),
                  label: "Buka Quick POS",
                  run: () => navigateTo("/kasir"),
                },
                {
                  id: nextId("open-stok"),
                  label: "Cek Sisa Stok",
                  run: () => navigateTo("/stok"),
                },
              ],
            };
          } else {
            reply = {
              id: nextId("a"),
              role: "assistant",
              text: "Menu yang dimaksud belum ditemukan. Silakan sebutkan nama menu, misalnya: 'Terjual Bakpia Keju 2 box'.",
            };
          }
        } else {
          const confirmId = nextId("confirm-sale");
          reply = {
            id: nextId("a"),
            role: "assistant",
            text:
              `Rencana Aksi (belum disimpan):\n` +
              previewItems.map((i) => `• Catat jualan: ${i.menuName} ×${i.qty} (${formatRp(i.sellPrice * i.qty)})`).join("\n") +
              `\n• Estimasi Omzet: +${formatRp(estRev)} | Profit: +${formatRp(estProfit)}\n` +
              `• Potong stok bahan sesuai resep\n\nApakah aksi ini sudah benar?`,
            badges: [{ label: "Menunggu Konfirmasi", tone: "warn" }],
            pendingConfirm: {
              id: confirmId,
              confirmLabel: "Ya, Catat & Potong Stok",
              onConfirm: () => {
                const sale = recordSale(
                  matchedLines.map((l) => ({ menuId: l.menuId, qty: l.qty })),
                  "ai-chat",
                  trimmed
                );
                if (!sale) return [];
                showToast(`Jualan dicatat (+${formatRp(sale.totalRevenue)})`);
                return [
                  { label: `Omzet +${formatRp(sale.totalRevenue)}`, tone: "ok" },
                  { label: `Laba +${formatRp(sale.totalProfit)}`, tone: "ok" },
                  { label: "Stok Terpotong", tone: "ok" },
                ];
              },
            },
          };
        }
      } else {
        reply = {
          id: nextId("a"),
          role: "assistant",
          text:
            "Menu yang disebut belum ketemu di daftar Dapur. Menu aktif sekarang: " +
            menus.map((m) => m.name).join(", ") +
            ".",
          actions: [
            {
              id: nextId("go-kasir"),
              label: "Catat Manual di Quick POS",
              run: () => navigateTo("/kasir"),
            },
          ],
        };
      }
    }
    // 2. Intent: Catat Belanja / Kulakan ("tuku", "beli", "kulakan", "tumbas")
    else if (/\b(tuku|beli|kulakan|tumbas|belanja)\b/.test(norm)) {
      const segments = norm.split(/,|dan|\n/).map((s) => s.trim()).filter(Boolean);
      const parsedItems: { name: string; qtyNum: number; unit: string; totalPrice: number }[] = [];

      segments.forEach((seg) => {
        const cleanSeg = seg.replace(/\b(tuku|beli|kulakan|tumbas|belanja|tadi|barusan)\b/g, "").trim();
        if (!cleanSeg) return;

        const priceMatch = cleanSeg.match(/(\d{4,7})\s*$/);
        const totalPrice = priceMatch ? Number(priceMatch[1]) : 35000;
        const withoutPrice = priceMatch ? cleanSeg.slice(0, priceMatch.index).trim() : cleanSeg;

        const qtyUnitMatch = withoutPrice.match(/(\d+(?:[.,]\d+)?)\s*(kg|gr|gram|liter|l|butir|btr|ekor|pak|rak|ikat|buah)?/i);
        const qtyNum = qtyUnitMatch ? parseFloat(qtyUnitMatch[1].replace(",", ".")) : 1;
        const unit = (qtyUnitMatch?.[2] || "kg").toLowerCase();
        const rawName = withoutPrice
          .replace(/(\d+(?:[.,]\d+)?)\s*(kg|gr|gram|liter|l|butir|btr|ekor|pak|rak|ikat|buah)?/gi, "")
          .trim();

        if (rawName.length >= 2) {
          const prettyName = rawName.replace(/\b\w/g, (c) => c.toUpperCase());
          parsedItems.push({ name: prettyName, qtyNum, unit, totalPrice });
        }
      });

      if (parsedItems.length > 0) {
        const totalSpend = parsedItems.reduce((acc, i) => acc + i.totalPrice, 0);
        if (autoAction) {
          const { updatedNames, priceAlerts } = recordPurchaseFromAi(parsedItems);
          reply = {
            id: nextId("a"),
            role: "assistant",
            text:
              `Beres! Kulakan udah dicatat (${formatRp(totalSpend)}):\n` +
              updatedNames.map((n) => `• ${n} → Stok & Master Bahan diupdate`).join("\n") +
              (priceAlerts.length > 0
                ? `\n\nMargin Guard: ${priceAlerts.join("; ")}. Pertimbangkan cek margin menu terkait.`
                : ""),
            badges: [
              { label: "Stok Bertambah", tone: "ok" },
              { label: "Master Bahan Update", tone: "ok" },
              { label: "Log Tersimpan", tone: "ok" },
            ],
            actions: [
              {
                id: nextId("cek-stok"),
                label: "Lihat Stok Dapur",
                run: () => navigateTo("/stok"),
              },
              {
                id: nextId("cek-dapur"),
                label: "Cek Margin Menu",
                run: () => navigateTo("/dapur"),
              },
            ],
          };
        } else {
          const confirmId = nextId("confirm-buy");
          reply = {
            id: nextId("a"),
            role: "assistant",
            text:
              `Rencana Aksi Kulakan (belum disimpan · Total ${formatRp(totalSpend)}):\n` +
              parsedItems
                .map((i) => `• Tambah stok: ${i.name} (${i.qtyNum} ${i.unit}) · ${formatRp(i.totalPrice)}`)
                .join("\n") +
              `\n• Update harga Master Bahan & cek Margin Guard\n\nApakah aksi ini sudah benar?`,
            badges: [{ label: "Menunggu Konfirmasi", tone: "warn" }],
            pendingConfirm: {
              id: confirmId,
              confirmLabel: "Ya, Simpan Kulakan & Stok",
              onConfirm: () => {
                const { priceAlerts } = recordPurchaseFromAi(parsedItems);
                showToast(`Kulakan (${parsedItems.length} item) tersimpan`);
                return [
                  { label: "Stok Bertambah", tone: "ok" },
                  { label: "Master Bahan Update", tone: "ok" },
                  ...(priceAlerts.length > 0
                    ? [{ label: "Ada Kenaikan Harga", tone: "warn" as const }]
                    : []),
                ];
              },
            },
          };
        }
      } else {
        reply = {
          id: nextId("a"),
          role: "assistant",
          text: "Format kulakan belum kebaca jelas. Coba contoh: 'Tuku telur bebek 30 butir 60rb, minyak 2 liter 38rb'.",
        };
      }
    }
    // 3. Intent: Cek Stok Menipis ("stok", "entek", "habis", "menipis", "kurang")
    else if (/\b(stok|entek|habis|menipis|kurang|belanja)\b/.test(norm)) {
      const lowStocks = stocks.filter((s) => s.qtyNum <= s.minThreshold);
      if (lowStocks.length === 0) {
        reply = {
          id: nextId("a"),
          role: "assistant",
          text: "Semua stok bahan dapur masih aman di atas batas minimal! Belum ada yang mendesak dibeli.",
          badges: [{ label: "Semua Stok Aman", tone: "ok" }],
        };
      } else {
        const actionId = nextId("add-shop");
        reply = {
          id: nextId("a"),
          role: "assistant",
          text:
            `Ada ${lowStocks.length} bahan yang stoknya menipis:\n` +
            lowStocks.map((s) => `• ${s.name}: sisa ${s.qtyNum} ${s.unit} (min ${s.minThreshold} ${s.unit})`).join("\n") +
            `\n\nMau langsung dimasukin ke Daftar Belanja & siap dikirim WA ke supplier?`,
          badges: [{ label: `${lowStocks.length} Stok Menipis`, tone: "warn" }],
          actions: [
            {
              id: actionId,
              label: `Masukkan ${lowStocks.length} Bahan ke Belanja`,
              doneLabel: "Sudah Masuk ke Daftar Belanja",
              run: () => {
                setShopping((prev) => {
                  const existingNames = new Set(prev.map((p) => p.name.toLowerCase()));
                  const additions = lowStocks
                    .filter((s) => !existingNames.has(s.name.toLowerCase()))
                    .map((s) => {
                      const { buyQty, estimatedCost } = estimateRestockCost(s, masterIngredients);
                      return {
                        id: nextId("shop-ai-" + s.id),
                        name: s.name,
                        qty: `${buyQty} ${s.unit}`,
                        estimatedCost,
                        supplier: suppliers[0]?.name || "Pasar Umum",
                        checked: true,
                      };
                    });
                  return [...additions, ...prev];
                });
                showToast(`${lowStocks.length} bahan menipis masuk ke Daftar Belanja`);
              },
            },
            {
              id: nextId("go-belanja"),
              label: "Buka & Kirim WA Supplier",
              run: () => navigateTo("/belanja"),
            },
          ],
        };
      }
    }
    // 4. Intent: Analisis Profit / Margin ("cuan", "untung", "margin", "laba", "harga")
    else if (/\b(cuan|untung|margin|laba|omzet|rekomendasi|harga)\b/.test(norm)) {
      const sorted = [...menus].sort(
        (a, b) => calcMarginPercent(b.hpp, b.sellPrice) - calcMarginPercent(a.hpp, a.sellPrice)
      );
      const best = sorted[0];
      const lowMenus = menus.filter(
        (m) => calcMarginPercent(m.hpp, m.sellPrice) < profile.targetMargin
      );
      const bestMargin = best ? calcMarginPercent(best.hpp, best.sellPrice) : 0;

      const actions: ChatAction[] = [];
      if (lowMenus.length > 0) {
        const targetMenu = lowMenus[0];
        const suggestedPrice = Math.ceil(targetMenu.hpp / (1 - profile.targetMargin / 100) / 500) * 500;
        actions.push({
          id: nextId("fix-price"),
          label: `Naikkan ${targetMenu.name} ke ${formatRp(suggestedPrice)}`,
          doneLabel: `Harga ${targetMenu.name} Diperbarui`,
          run: () => {
            setMenus((prev) =>
              prev.map((m) =>
                m.id === targetMenu.id ? { ...m, sellPrice: suggestedPrice } : m
              )
            );
            showToast(`Harga ${targetMenu.name} disesuaikan ke ${formatRp(suggestedPrice)}`);
          },
        });
      }
      actions.push({
        id: nextId("go-laporan"),
        label: "Buka Laporan Keuangan",
        run: () => navigateTo("/laporan"),
      });

      reply = {
        id: nextId("a"),
        role: "assistant",
        text:
          `Rekap kondisi toko hari ini:\n` +
          `• Omzet: ${formatRp(dailyRevenue)} | Laba Bersih: ${formatRp(dailyNetProfit)}\n` +
          (best ? `• Menu paling cuan: ${best.name} (Margin ${bestMargin}%)\n` : "") +
          (lowMenus.length > 0
            ? `• ${lowMenus.length} menu di bawah target margin ${profile.targetMargin}%: ${lowMenus.map((m) => `${m.name} (${calcMarginPercent(m.hpp, m.sellPrice)}%)`).join(", ")}.`
            : `• Semua menu aman di atas target margin ${profile.targetMargin}%!`),
        badges: [
          { label: `Omzet ${formatRp(dailyRevenue)}`, tone: "ok" },
          { label: `Laba ${formatRp(dailyNetProfit)}`, tone: "ok" },
        ],
        actions,
      };
    }
    // Fallback helpful guide
    else {
      reply = {
        id: nextId("a"),
        role: "assistant",
        text:
          "Aku bisa bantu langsung eksekusi operasional warungmu. Coba ketik atau ucapin:\n" +
          "• 'Payu Bakpia Keju 2, Wedang Uwuh 3' (catat jualan + potong stok)\n" +
          "• 'Tuku endog 30 butir 60rb' (catat belanja + update stok)\n" +
          "• 'Stok opo sing meh entek?' (cek stok + masuk daftar belanja)\n" +
          "• 'Menu opo sing paling cuan?' (cek profit & margin guard)",
      };
    }

    setMessages((prev) => [
      ...prev,
      { ...userMsg, isNew: true },
      { ...reply, isNew: true },
    ]);
    setInput("");
  };

  const handleBack = () => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (isRecording) stopRecording();
    if (cameraActive) stopCamera();
    if (overlayMode) {
      onBack?.();
      return;
    }
    const navigateBack = () => {
      if (onBack) {
        onBack();
        return;
      }
      if (typeof window !== "undefined" && window.history.length > 1) {
        router.back();
      } else {
        router.push("/");
      }
    };
    if (!screenRef.current) {
      navigateBack();
      return;
    }
    gsap.to(screenRef.current, {
      xPercent: 100,
      duration: 0.24,
      ease: "power3.out",
      force3D: true,
      onComplete: navigateBack,
    });
  };

  const hasSendContent = input.trim().length > 0 || Boolean(notaPreview);

  return (
    <div ref={screenRef} className={styles.waScreen}>
      <header className={styles.waTopBar}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <button
            type="button"
            className={styles.waGlassBackOrb}
            onClick={(e) => {
              triggerSpringPress(e.currentTarget, 0.9);
              handleBack();
            }}
            aria-label="Kembali"
          >
            <ChevronLeftIcon />
          </button>

          <div className={styles.waProfileCapsule}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              <Image
                src="/icons/icon-192.png"
                alt="PawonAI"
                width={32}
                height={32}
                style={{ borderRadius: 999, objectFit: "cover", display: "block" }}
              />
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  right: -1,
                  bottom: -1,
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  background: "#10b981",
                  border: "2px solid #ffffff",
                }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 750,
                  letterSpacing: "-0.015em",
                  color: "#08182e",
                  lineHeight: 1.15,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                PawonAI
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  color: isRecording ? "#d92d20" : "#047857",
                  fontWeight: 650,
                  whiteSpace: "nowrap",
                }}
              >
                {isRecording
                  ? "Mendengarkan..."
                  : isScanningPurchase || isCopilotPending
                    ? "Memproses AI..."
                    : "Asisten Aktif"}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.waHeaderActions}>
          {messages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setMessages([buildWelcomeMessage(profile.owner)]);
                setConfirmStates({});
                setDoneActions({});
                if (typeof window !== "undefined") {
                  window.localStorage.removeItem(CHAT_STORAGE_KEY);
                }
                showToast("Riwayat chat dibersihkan");
              }}
              className={styles.badge}
              style={{
                cursor: "pointer",
                border: "none",
                background:
                  "linear-gradient(145deg, rgba(255, 255, 255, 0.88), rgba(235, 243, 255, 0.72))",
                boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 0 0 1px rgba(8, 61, 98, 0.08)",
                color: "#083d62",
              }}
              aria-label="Bersihkan riwayat chat"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAutoAction((prev) => {
                const next = !prev;
                showToast(
                  next
                    ? "Mode Auto-Action AKTIF (eksekusi langsung)"
                    : "Mode Konfirmasi AKTIF (cek dulu sebelum eksekusi)"
                );
                return next;
              });
            }}
            className={`${styles.badge} ${autoAction ? styles.badgeOk : styles.badgeWarn}`}
            style={{
              border: "none",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
            aria-label="Toggle mode auto action"
          >
            {autoAction ? <ZapIcon size={12} /> : <ShieldCheckIcon size={12} />}
            <span>{autoAction ? "Auto" : "Konfirmasi"}</span>
          </button>
        </div>
      </header>

      <div className={styles.waQuickRow}>
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className={styles.waQuickChip}
            onClick={(e) => {
              triggerSpringPress(e.currentTarget, 0.95);
              if (mediaMenuOpen || cameraActive) closeMediaTray();
              processUserMessage(prompt);
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      <div ref={scrollRef} className={styles.waMessages}>
        {!isDemoMode() &&
          (() => {
            const inlineIds = new Set(
              messages
                .map((m) => m.pendingConfirm?.id)
                .filter((id): id is string => Boolean(id))
            );
            const persisted = pendingProposals.filter(
              (p) => !inlineIds.has(p.id) && !confirmStates[p.id]
            );
            if (persisted.length === 0) return null;
            return (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 18,
                  background: "rgba(255, 251, 235, 0.88)",
                  backdropFilter: "blur(18px) saturate(180%)",
                  WebkitBackdropFilter: "blur(18px) saturate(180%)",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  boxShadow: "0 8px 20px -8px rgba(180, 83, 9, 0.22)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 750,
                    color: "#b45309",
                  }}
                >
                  <AlertTriangleIcon size={14} />
                  <span>Menunggu Konfirmasi ({persisted.length})</span>
                </div>
                {persisted.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      paddingTop: 6,
                      borderTop: "1px dashed rgba(180, 83, 9, 0.2)",
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 650, color: "#08182e", lineHeight: 1.4 }}>
                      {p.summary || p.transcript}
                    </div>
                    {p.assistantReply && p.assistantReply !== p.summary && (
                      <div style={{ fontSize: 11.5, color: "#52647c", lineHeight: 1.35 }}>
                        {p.assistantReply}
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: 6 }}>
                      <LiquidButton
                        variant="primary"
                        disabled={busyConfirmId === p.id}
                        style={{ minHeight: 34, fontSize: 12 }}
                        onClick={async () => {
                          setBusyConfirmId(p.id);
                          try {
                            await acceptProposal(p.id);
                            refreshPawonData();
                            setConfirmStates((prev) => ({
                              ...prev,
                              [p.id]: {
                                status: "confirmed",
                                badges: [{ label: "Dieksekusi", tone: "ok" }],
                              },
                            }));
                            showToast("Aksi AI berhasil dieksekusi");
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : "Gagal mengeksekusi proposal"
                            );
                          } finally {
                            setBusyConfirmId(null);
                          }
                        }}
                      >
                        <CheckIcon size={13} />
                        <span>{busyConfirmId === p.id ? "Menyimpan..." : "Ya, Eksekusi"}</span>
                      </LiquidButton>
                      <LiquidButton
                        variant="glass"
                        disabled={busyConfirmId === p.id}
                        style={{ minHeight: 34, fontSize: 12 }}
                        onClick={async () => {
                          setBusyConfirmId(p.id);
                          try {
                            await rejectProposal(p.id);
                            setConfirmStates((prev) => ({
                              ...prev,
                              [p.id]: {
                                status: "cancelled",
                                badges: [{ label: "Ditolak", tone: "danger" }],
                              },
                            }));
                            showToast("Proposal AI ditolak");
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : "Gagal menolak proposal"
                            );
                          } finally {
                            setBusyConfirmId(null);
                          }
                        }}
                      >
                        <XIcon size={13} />
                        <span>Tolak</span>
                      </LiquidButton>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        {(() => {
          const latestAssistantId =
            [...messages].reverse().find((m) => m.role === "assistant")?.id ?? null;
          return messages.map((msg) => {
            const isUser = msg.role === "user";
            const shouldTypewrite = !isUser && Boolean(msg.isNew) && msg.id === latestAssistantId;
            return (
              <div
                key={msg.id}
                className={`${isUser ? styles.waBubbleUser : styles.waBubbleAssistant} ${
                  msg.isNew ? styles.waMsgEnter : ""
                }`}
              >
                {msg.imageUrl && (
                  <div
                    style={{
                      position: "relative",
                      width: 190,
                      height: 130,
                      borderRadius: 10,
                      overflow: "hidden",
                      marginBottom: 6,
                      border: "1px solid rgba(255, 255, 255, 0.28)",
                    }}
                  >
                    <Image
                      src={msg.imageUrl}
                      alt="Foto nota belanja"
                      fill
                      unoptimized
                      style={{ objectFit: "cover" }}
                    />
                  </div>
                )}
                <div>
                  <TypewriterText
                    text={msg.text}
                    animate={shouldTypewrite}
                    onProgress={() => {
                      if (scrollRef.current) {
                        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
                      }
                    }}
                  />
                </div>

              {(confirmStates[msg.pendingConfirm?.id || ""]?.badges || msg.badges) && (
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }}>
                  {(confirmStates[msg.pendingConfirm?.id || ""]?.badges || msg.badges || []).map((b) => {
                    const isWarn = b.tone === "warn";
                    const isDanger = b.tone === "danger";
                    return (
                      <span
                        key={b.label}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontSize: 10.5,
                          fontWeight: 650,
                          padding: "2px 7px",
                          borderRadius: 999,
                          background: isDanger
                            ? "rgba(239, 68, 68, 0.14)"
                            : isWarn
                              ? "rgba(245, 158, 11, 0.16)"
                              : "rgba(16, 185, 129, 0.14)",
                          color: isDanger ? "#b91c1c" : isWarn ? "#b45309" : "#047857",
                        }}
                      >
                        {isDanger ? (
                          <XIcon size={11} />
                        ) : isWarn ? (
                          <AlertTriangleIcon size={11} />
                        ) : (
                          <CheckIcon size={11} />
                        )}
                        <span>{b.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {msg.pendingConfirm && !confirmStates[msg.pendingConfirm.id] && (
                <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: 6, marginTop: 8 }}>
                  <LiquidButton
                    variant="primary"
                    disabled={busyConfirmId === msg.pendingConfirm.id}
                    onClick={async () => {
                      const confirmObj = msg.pendingConfirm;
                      if (!confirmObj) return;
                      setBusyConfirmId(confirmObj.id);
                      try {
                        const resultBadges = await confirmObj.onConfirm();
                        setConfirmStates((prev) => ({
                          ...prev,
                          [confirmObj.id]: { status: "confirmed", badges: resultBadges },
                        }));
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : "Gagal mengeksekusi aksi");
                      } finally {
                        setBusyConfirmId(null);
                      }
                    }}
                  >
                    <CheckIcon size={14} />
                    <span>
                      {busyConfirmId === msg.pendingConfirm.id
                        ? "Menyimpan..."
                        : msg.pendingConfirm.confirmLabel}
                    </span>
                  </LiquidButton>
                  <LiquidButton
                    variant="glass"
                    disabled={busyConfirmId === msg.pendingConfirm.id}
                    onClick={async () => {
                      const confirmObj = msg.pendingConfirm;
                      if (!confirmObj) return;
                      if (confirmObj.onReject) {
                        setBusyConfirmId(confirmObj.id);
                        try {
                          await confirmObj.onReject();
                        } catch {
                          // ignore reject error and still close card locally
                        } finally {
                          setBusyConfirmId(null);
                        }
                      }
                      setConfirmStates((prev) => ({
                        ...prev,
                        [confirmObj.id]: {
                          status: "cancelled",
                          badges: [{ label: "Dibatalkan", tone: "danger" }],
                        },
                      }));
                      showToast("Aksi dibatalkan, data tidak berubah");
                    }}
                  >
                    <XIcon size={14} />
                    <span>Batal</span>
                  </LiquidButton>
                </div>
              )}

              {msg.citations && msg.citations.length > 0 && (
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 7 }}>
                  {msg.citations.slice(0, 3).map((cit) => (
                    <span
                      key={cit.id}
                      title={cit.snippet}
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: "2px 7px",
                        borderRadius: 999,
                        background: "rgba(8, 61, 98, 0.08)",
                        color: "#083d62",
                      }}
                    >
                      {cit.title}
                    </span>
                  ))}
                </div>
              )}

              {!isUser && msg.id !== "welcome" && !msg.isLoading && !isDemoMode() && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
                  {(["up", "down"] as const).map((rating) => {
                    const selected = feedbackStates[msg.id] === rating;
                    return (
                      <button
                        key={rating}
                        type="button"
                        aria-label={rating === "up" ? "Jawaban membantu" : "Jawaban kurang tepat"}
                        onClick={() => {
                          setFeedbackStates((prev) => ({ ...prev, [msg.id]: rating }));
                          void sendFeedback({
                            proposalId: msg.proposalId ?? null,
                            userMessage: msg.userPrompt || "",
                            aiReply: msg.text,
                            rating,
                          }).then(() => {
                            showToast(
                              rating === "up"
                                ? "Terima kasih atas penilaiannya!"
                                : "Masukan dicatat untuk perbaikan PawonAI"
                            );
                          });
                        }}
                        style={{
                          border: "1px solid rgba(8, 61, 98, 0.14)",
                          background: selected ? "rgba(8, 61, 98, 0.14)" : "rgba(255,255,255,0.55)",
                          color: selected ? "#083d62" : "#52647c",
                          borderRadius: 999,
                          padding: "4px 10px",
                          fontSize: 11,
                          fontWeight: 650,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          touchAction: "manipulation",
                        }}
                      >
                        {rating === "up" ? (
                          <>
                            <CheckIcon size={11} />
                            <span>Membantu</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangleIcon size={11} />
                            <span>Perbaiki</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {msg.actions && msg.actions.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                  {msg.actions.map((act) => {
                    const isDone = Boolean(doneActions[act.id]);
                    return (
                      <LiquidButton
                        key={act.id}
                        variant={isDone ? "glass" : "primary"}
                        disabled={isDone && Boolean(act.doneLabel)}
                        onClick={() => {
                          act.run();
                          if (act.doneLabel) {
                            setDoneActions((prev) => ({ ...prev, [act.id]: true }));
                          }
                        }}
                      >
                        <span>{isDone && act.doneLabel ? act.doneLabel : act.label}</span>
                      </LiquidButton>
                    );
                  })}
                </div>
              )}
            </div>
          );
          });
        })()}
        {(isCopilotPending || isScanningPurchase) && (
          <div
            className={`${styles.waBubbleAssistant} ${styles.waMsgEnter}`}
            aria-live="polite"
            aria-label="PawonAI sedang mengetik"
          >
            <div className={styles.waTypingRow}>
              <span className={styles.waTypingDots} aria-hidden="true">
                <span className={styles.waTypingDot} />
                <span className={styles.waTypingDot} />
                <span className={styles.waTypingDot} />
              </span>
              <span style={{ fontSize: 12, color: "#475569", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 5 }}>
                {isScanningPurchase ? (
                  <>
                    <CameraIcon size={13} />
                    <span>Membaca nota belanja...</span>
                  </>
                ) : (
                  <>
                    <ZapIcon size={13} />
                    <span>PawonAI sedang mengetik...</span>
                  </>
                )}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className={styles.waComposer}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: "none" }}
          onChange={handleMediaFileChange}
        />

        {notaPreview && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "7px 10px",
              borderRadius: 18,
              background: "rgba(255, 255, 255, 0.76)",
              backdropFilter: "blur(20px) saturate(180%)",
              WebkitBackdropFilter: "blur(20px) saturate(180%)",
              boxShadow:
                "inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 0 0 1px rgba(16, 185, 129, 0.25), 0 6px 16px -6px rgba(8, 61, 98, 0.14)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  position: "relative",
                  width: 44,
                  height: 44,
                  borderRadius: 8,
                  overflow: "hidden",
                  flexShrink: 0,
                }}
              >
                <Image
                  src={notaPreview}
                  alt="Preview foto nota"
                  fill
                  unoptimized
                  style={{ objectFit: "cover" }}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#065f46" }}>
                  Foto nota siap dipindai AI
                </div>
                <div style={{ fontSize: 11, color: "#047857" }}>
                  Tekan Kirim untuk ekstrak item belanja
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={clearPreview}
              aria-label="Hapus foto nota"
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                border: "none",
                background: "rgba(239, 68, 68, 0.12)",
                color: "#b91c1c",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <XIcon size={14} />
            </button>
          </div>
        )}

        {isRecording && (
          <div
            role="status"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "7px 12px",
              borderRadius: 999,
              background: "rgba(255, 255, 255, 0.8)",
              backdropFilter: "blur(20px) saturate(180%)",
              WebkitBackdropFilter: "blur(20px) saturate(180%)",
              boxShadow:
                "inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 0 0 1px rgba(217, 45, 32, 0.24), 0 6px 16px -6px rgba(217, 45, 32, 0.18)",
              fontSize: 11.5,
              fontWeight: 650,
              color: "#b91c1c",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#dc2626",
                  display: "inline-block",
                }}
              />
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <MicIcon size={13} />
                <span>{voiceStatus}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={stopRecording}
              style={{
                border: "none",
                background: "rgba(239, 68, 68, 0.14)",
                color: "#b91c1c",
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <XIcon size={11} />
              <span>Stop</span>
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (notaPreview) {
              void processReceiptScan(notaPreview, input);
            } else {
              processUserMessage(input);
            }
          }}
          style={{ display: "flex", gap: 8, alignItems: "center" }}
        >
          <div className={styles.waInputPill}>
            <button
              type="button"
              onClick={handleToggleMedia}
              className={`${styles.waInlineGlassBtn} ${
                mediaMenuOpen || cameraActive || notaPreview
                  ? styles.waInlineGlassBtnActive
                  : ""
              }`}
              aria-label="Foto nota atau pilih media"
              aria-expanded={mediaMenuOpen || cameraActive}
              title="Foto nota / pilih media"
            >
              <CameraIcon size={18} />
            </button>

            <input
              ref={inputRef}
              className={styles.waInputInner}
              placeholder={
                notaPreview
                  ? "Tambah catatan nota (opsional)..."
                  : "Pesan ke PawonAI..."
              }
              value={input}
              onChange={(e) => {
                if (mediaMenuOpen || cameraActive) {
                  closeMediaTray();
                }
                setInput(e.target.value);
              }}
            />

            <button
              type="button"
              onClick={() => {
                if (isRecording) stopRecording();
                setVoiceLang((prev) => (prev === "id-ID" ? "jv-ID" : "id-ID"));
              }}
              className={`${styles.waLangGlassBtn} ${
                voiceLang === "jv-ID" ? styles.waLangGlassBtnJv : ""
              }`}
              aria-label="Ubah bahasa pengenalan suara"
              title="Bahasa suara (Indonesia / Jawa)"
            >
              <span>{voiceLang === "jv-ID" ? "JV" : "ID"}</span>
            </button>
          </div>

          {hasSendContent ? (
            <button
              type="submit"
              disabled={isScanningPurchase}
              className={styles.waActionOrb}
              aria-label={isScanningPurchase ? "Memindai nota" : "Kirim pesan"}
              title={isScanningPurchase ? "Memindai..." : "Kirim"}
            >
              <SendIcon size={19} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`${styles.waActionOrb} ${
                isRecording ? styles.waActionOrbRecording : styles.waActionOrbGlass
              }`}
              aria-label={isRecording ? "Hentikan rekaman suara" : "Rekam suara"}
              aria-pressed={isRecording}
              title={isRecording ? "Hentikan rekaman" : "Ketuk untuk bicara"}
            >
              <MicIcon size={20} />
            </button>
          )}
        </form>

        <div
          className={`${styles.waMediaTray} ${
            mediaMenuOpen || cameraActive ? styles.waMediaTrayOpen : ""
          }`}
          aria-hidden={!mediaMenuOpen && !cameraActive}
        >
          <div className={styles.waMediaTrayInner}>
            <div
              className={styles.waMediaTrayCard}
              style={{
                touchAction: "pan-x",
                ...(trayDragY > 0
                  ? {
                      transform: `translateY(${trayDragY}px)`,
                      opacity: Math.max(0.45, 1 - trayDragY / 140),
                      transition: "none",
                    }
                  : {}),
              }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                trayDragStartYRef.current = e.clientY;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore synthetic pointer events
                }
              }}
              onPointerMove={(e) => {
                if (trayDragStartYRef.current === null) return;
                const delta = Math.max(0, e.clientY - trayDragStartYRef.current);
                setTrayDragY(delta);
              }}
              onPointerUp={(e) => {
                if (trayDragStartYRef.current === null) return;
                const delta = Math.max(0, e.clientY - trayDragStartYRef.current);
                trayDragStartYRef.current = null;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                if (delta >= 36) {
                  closeMediaTray();
                } else {
                  setTrayDragY(0);
                }
              }}
              onPointerCancel={() => {
                trayDragStartYRef.current = null;
                setTrayDragY(0);
              }}
            >
              <button
                type="button"
                data-no-spring="true"
                onClick={closeMediaTray}
                aria-label="Geser ke bawah untuk menutup menu kamera"
                style={{
                  border: "none",
                  background: "transparent",
                  padding: "2px 0 4px",
                  cursor: "grab",
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <span className={styles.waSheetGrabber} aria-hidden="true" />
              </button>
              {cameraActive ? (
                <>
                  <div className={styles.cameraBox}>
                    <video ref={videoRef} playsInline muted className={styles.cameraVideo} />
                    <div className={styles.cameraReticle} />
                  </div>
                  <LiquidButton variant="primary" onClick={handleCapturePhoto}>
                    Jepret Foto
                  </LiquidButton>
                </>
              ) : (
                <>
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: "#083d62",
                    }}
                  >
                    Scan Foto Nota Belanja
                  </div>
                  {cameraError && (
                    <div style={{ fontSize: 11.5, color: "#b45309", fontWeight: 600 }}>
                      {cameraError}
                    </div>
                  )}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <LiquidButton variant="glass" onClick={startCamera}>
                      Buka Kamera
                    </LiquidButton>
                    <LiquidButton variant="glass" onClick={() => fileInputRef.current?.click()}>
                      Pilih Galeri
                    </LiquidButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
