"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchBackendHealth } from "@/lib/api";

export default function HomePage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["backend-health"],
    queryFn: fetchBackendHealth,
    retry: false,
  });

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "440px",
          background: "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(16px)",
          borderRadius: "24px",
          padding: "28px",
          border: "1px solid rgba(15, 23, 42, 0.08)",
          boxShadow: "0 16px 40px rgba(15, 23, 42, 0.06)",
        }}
      >
        <p
          style={{
            fontSize: "12px",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#0284c7",
            marginBottom: "8px",
          }}
        >
          Jogja AI Innovation Sprint 2026
        </p>
        <h1 style={{ fontSize: "26px", fontWeight: 700, marginBottom: "8px" }}>
          PawonAI Boilerplate
        </h1>
        <p style={{ fontSize: "14px", color: "#475569", lineHeight: 1.5 }}>
          Next.js 16 App Router + Rust Axum API starter siap dikembangkan dari
          nol.
        </p>

        <div
          style={{
            marginTop: "20px",
            padding: "14px 16px",
            borderRadius: "14px",
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            fontSize: "13px",
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: "6px" }}>
            Status Backend (`/api/v1/health`)
          </div>
          {isLoading && <p style={{ color: "#64748b" }}>Memeriksa koneksi...</p>}
          {isError && (
            <p style={{ color: "#dc2626" }}>
              Belum terhubung:{" "}
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          )}
          {data && (
            <div style={{ color: "#15803d", lineHeight: 1.6 }}>
              <div>Service: {data.service} ({data.version})</div>
              <div>Status: {data.status} · DB: {data.database}</div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          style={{
            marginTop: "16px",
            width: "100%",
            padding: "12px 16px",
            borderRadius: "12px",
            border: "none",
            background: "#0f172a",
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Cek Koneksi Backend
        </button>
      </section>
    </main>
  );
}
