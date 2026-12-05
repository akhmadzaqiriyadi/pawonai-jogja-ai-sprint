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
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore stop errors on already-ended instances
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setStatusMessage("Rekaman selesai. Periksa teks lalu kirim.");
  }, []);

  useEffect(() => {
    return () => {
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

  const toggleRecording = useCallback(() => {
    if (typeof window === "undefined") return;
    if (isRecording) {
      stopRecording();
      return;
    }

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
      const code = ev?.error || "";
      if (code === "aborted") {
        recognitionRef.current = null;
        setIsRecording(false);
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
      recognitionRef.current = null;
      setIsRecording(false);
      setStatusMessage("Rekaman selesai. Periksa teks lalu kirim.");
      onFinishRef.current?.();
    };

    try {
      rec.start();
    } catch {
      const msg = "Tidak dapat memulai mikrofon.";
      recognitionRef.current = null;
      setIsRecording(false);
      setStatusMessage(msg);
      onErrorRef.current?.(msg);
    }
  }, [isRecording, lang, stopRecording]);

  return {
    isRecording,
    statusMessage,
    setStatusMessage,
    toggleRecording,
    stopRecording,
  };
}
