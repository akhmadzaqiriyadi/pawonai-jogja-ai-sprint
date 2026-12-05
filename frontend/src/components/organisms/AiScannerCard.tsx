"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CameraIcon, LiquidButton } from "@/components/atoms";
import { useCameraCapture, usePurchases } from "@/hooks";
import { usePawonUiStore } from "@/store/usePawonUiStore";
import styles from "@/styles/pawonai.module.css";
import { formatRp, type AiParsedItem } from "@/types/pawonai";

gsap.registerPlugin(useGSAP);

interface AiScannerCardProps {
  onApplyHpp: (items: AiParsedItem[]) => void;
}

export function AiScannerCard({ onApplyHpp }: AiScannerCardProps) {
  const hasSession = usePawonUiStore((s) => s.hasSession);
  const [aiParsed, setAiParsed] = useState<AiParsedItem[] | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const aiBoxRef = useRef<HTMLDivElement>(null);

  const { scanPurchase, isScanningPurchase } = usePurchases(hasSession, []);
  const {
    cameraActive,
    cameraError,
    previewDataUrl: notaPreview,
    fileInputRef,
    videoRef,
    startCamera,
    capturePhoto,
    handleFileChange,
  } = useCameraCapture();

  useGSAP(
    () => {
      if (!aiParsed || !aiBoxRef.current) return;
      const rows = aiBoxRef.current.querySelectorAll("[data-gsap-ai]");
      gsap.fromTo(
        aiBoxRef.current,
        { y: 12, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 0.34, ease: "power3.out" }
      );
      if (rows.length) {
        gsap.fromTo(
          rows,
          { x: -12, opacity: 0 },
          { x: 0, opacity: 1, duration: 0.36, stagger: 0.08, delay: 0.06, ease: "power2.out" }
        );
      }
    },
    { dependencies: [aiParsed], scope: aiBoxRef }
  );

  const runAiParse = async () => {
    setAiParsed(null);
    setScanError(null);
    try {
      const formData = new FormData();
      formData.append("sourceType", "receipt_photo");
      formData.append("transcript", "Scan nota belanja pasar");

      if (notaPreview) {
        const blobRes = await fetch(notaPreview);
        const blob = await blobRes.blob();
        formData.append("file", blob, "nota-belanja.jpg");
      }

      const data = await scanPurchase(formData);
      const mapped = data.extractedItems.map((it) => ({
        item: it.ingredientName,
        qty: `${it.qty} ${it.unit}`,
        price: Math.round(it.qty * it.newUnitPrice),
      }));
      setAiParsed(mapped);
      onApplyHpp(mapped);
    } catch {
      setScanError("Gagal memproses AI scan. Periksa koneksi backend.");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div data-gsap-item className={styles.card}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />

          <div className={styles.cameraBox}>
            {cameraActive ? (
              <>
                <video ref={videoRef} playsInline muted className={styles.cameraVideo} />
                <div className={styles.cameraReticle} />
              </>
            ) : notaPreview ? (
              <Image
                src={notaPreview}
                alt="Hasil Foto Nota"
                fill
                unoptimized
                style={{ objectFit: "cover" }}
              />
            ) : (
              <div style={{ textAlign: "center", padding: 16 }}>
                <CameraIcon size={32} />
                <div style={{ fontSize: 13, fontWeight: 650, marginTop: 8 }}>
                  {cameraError || "Arahkan kamera ke nota belanja pasar"}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {cameraActive ? (
              <LiquidButton variant="primary" onClick={capturePhoto}>
                Jepret Foto
              </LiquidButton>
            ) : (
              <LiquidButton variant="glass" onClick={startCamera}>
                Buka Kamera
              </LiquidButton>
            )}
            <LiquidButton variant="glass" onClick={() => fileInputRef.current?.click()}>
              Pilih Galeri
            </LiquidButton>
          </div>

          <LiquidButton variant="primary" onClick={runAiParse} disabled={isScanningPurchase || !notaPreview}>
            {isScanningPurchase ? "Membaca Nota..." : "Ekstrak Item dari Foto Nota"}
          </LiquidButton>

          {scanError && (
            <div
              role="alert"
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "#b42318",
                textAlign: "center",
              }}
            >
              {scanError}
            </div>
          )}
        </div>

        {aiParsed && (
          <div ref={aiBoxRef} className={styles.aiStreamBubble}>
            <div style={{ fontWeight: 700, marginBottom: 6, color: "#083d62" }}>
              Hasil Ekstraksi AI
            </div>
            {aiParsed.map((row) => (
              <div key={row.item} data-gsap-ai className={styles.rowLine}>
                <span>
                  {row.item} ({row.qty})
                </span>
                <strong>{formatRp(row.price)}</strong>
              </div>
            ))}
            <div style={{ marginTop: 8, fontSize: 12, fontWeight: 650, color: "#047857" }}>
              ✓ Stok, Master Bahan, & Log Aktivitas sudah diperbarui otomatis.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
