"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";

export function useCameraCapture() {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setPreviewDataUrl(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Kamera langsung tidak tersedia di browser ini. Gunakan Galeri/Upload.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError("Izin kamera ditolak atau tidak ditemukan. Gunakan tombol Galeri di bawah.");
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      setPreviewDataUrl(canvas.toDataURL("image/jpeg", 0.88));
    }
    stopCamera();
  }, [stopCamera]);

  const handleFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      stopCamera();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setPreviewDataUrl(reader.result);
      };
      reader.readAsDataURL(file);
    },
    [stopCamera]
  );

  const clearPreview = useCallback(() => {
    setPreviewDataUrl(null);
    setCameraError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  return {
    cameraActive,
    cameraError,
    previewDataUrl,
    fileInputRef,
    videoRef,
    startCamera,
    stopCamera,
    capturePhoto,
    handleFileChange,
    clearPreview,
  };
}
