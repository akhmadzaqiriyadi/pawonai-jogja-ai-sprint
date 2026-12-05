"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface RecInstance {
  lang: string;
  interimResults: boolean;
  onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (ev: { error?: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export interface UseVoiceRecognitionOptions {
  lang?: "id-ID" | "jv-ID";
  onError?: (message: string) => void;
  onFinish?: () => void;
}

const SPEECH_ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser.",
  "service-not-allowed": "Layanan mikrofon diblokir oleh browser.",
  "no-speech": "Suara tidak terdeteksi. Coba bicara lebih dekat ke mikrofon.",
  "audio-capture": "Mikrofon tidak ditemukan pada perangkat ini.",
  network: "Koneksi pengenalan suara bermasalah. Coba lagi.",
};

async function isMicPermissionGranted(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return false;
  }
  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    return status.state === "granted";
  } catch {
    return false;
  }
}

export function useVoiceRecognition(
  onTranscript: (text: string) => void,
  options: UseVoiceRecognitionOptions = {}
) {
  const { lang = "id-ID", onError, onFinish } = options;
  const [isRecording, setIsRecording] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    "Ketuk mikrofon untuk mulai merekam suara"
  );

  const recognitionRef = useRef<RecInstance | null>(null);
  const sessionIdRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startSessionRef = useRef<(allowRetry: boolean) => void>(() => {});
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const stopRecording = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        try {
          rec.abort?.();
        } catch {
          // ignore cleanup errors
        }
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setStatusMessage("Rekaman selesai. Periksa teks lalu kirim.");
  }, []);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
      const rec = recognitionRef.current;
      if (rec) {
        try {
          rec.abort?.();
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const startSession = useCallback(
    (allowRetry: boolean) => {
      if (typeof window === "undefined") return;

      const SpeechRec =
        (
          window as unknown as {
            SpeechRecognition?: new () => RecInstance;
            webkitSpeechRecognition?: new () => RecInstance;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => RecInstance;
          }
        ).webkitSpeechRecognition;

      if (!SpeechRec) {
        const msg =
          "Browser belum mendukung Web Speech API, silakan ketik langsung.";
        setStatusMessage(msg);
        onErrorRef.current?.(msg);
        return;
      }

      // Abort any lingering previous recognition instance cleanly before starting a new one
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort?.();
        } catch {
          // ignore abort errors
        }
        recognitionRef.current = null;
      }

      const sessionId = ++sessionIdRef.current;
      const rec = new SpeechRec();
      rec.lang = lang;
      rec.interimResults = true;
      recognitionRef.current = rec;
      setIsRecording(true);
      setStatusMessage(
        lang === "jv-ID"
          ? "Mendengarkan suara (Basa Jawa)..."
          : "Mendengarkan suara (Bahasa Indonesia)..."
      );

      rec.onresult = (ev) => {
        if (sessionIdRef.current !== sessionId) return;
        const transcript = Array.from(ev.results)
          .map((r) => r[0]?.transcript || "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (transcript) {
          onTranscriptRef.current(transcript);
        }
      };

      rec.onerror = (ev) => {
        if (sessionIdRef.current !== sessionId) return;
        const code = ev?.error || "";
        if (code === "aborted") {
          recognitionRef.current = null;
          setIsRecording(false);
          return;
        }

        // Handle browser race when mic is still releasing from the previous recording
        if (
          allowRetry &&
          (code === "not-allowed" || code === "audio-capture")
        ) {
          void isMicPermissionGranted().then((granted) => {
            if (sessionIdRef.current !== sessionId) return;
            if (granted) {
              recognitionRef.current = null;
              retryTimerRef.current = setTimeout(() => {
                startSessionRef.current(false);
              }, 180);
              return;
            }
            const msg =
              SPEECH_ERROR_MESSAGES[code] ||
              "Gagal mengakses mikrofon. Pastikan izin mikrofon aktif.";
            recognitionRef.current = null;
            setIsRecording(false);
            setStatusMessage(msg);
            onErrorRef.current?.(msg);
          });
          return;
        }

        const msg =
          SPEECH_ERROR_MESSAGES[code] ||
          "Gagal mengakses mikrofon. Pastikan izin mikrofon aktif.";
        recognitionRef.current = null;
        setIsRecording(false);
        setStatusMessage(msg);
        onErrorRef.current?.(msg);
      };

      rec.onend = () => {
        if (sessionIdRef.current !== sessionId) return;
        recognitionRef.current = null;
        setIsRecording(false);
        setStatusMessage("Rekaman selesai. Periksa teks lalu kirim.");
        onFinishRef.current?.();
      };

      try {
        rec.start();
      } catch {
        if (allowRetry) {
          recognitionRef.current = null;
          retryTimerRef.current = setTimeout(() => {
            startSessionRef.current(false);
          }, 180);
          return;
        }
        const msg = "Tidak dapat memulai mikrofon.";
        recognitionRef.current = null;
        setIsRecording(false);
        setStatusMessage(msg);
        onErrorRef.current?.(msg);
      }
    },
    [lang]
  );

  useEffect(() => {
    startSessionRef.current = startSession;
  }, [startSession]);

  const toggleRecording = useCallback(() => {
    if (typeof window === "undefined") return;
    if (isRecording) {
      stopRecording();
      return;
    }
    startSession(true);
  }, [isRecording, startSession, stopRecording]);

  return {
    isRecording,
    statusMessage,
    setStatusMessage,
    toggleRecording,
    stopRecording,
  };
}
