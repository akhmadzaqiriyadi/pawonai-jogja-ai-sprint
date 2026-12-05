import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { QueryProvider } from "@/components/QueryProvider";
import { PwaRegister } from "@/components/molecules";
import { PawonaiProvider } from "@/context/PawonaiContext";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PawonAI — Jogja AI Sprint 2026",
  description: "Asisten Dapur & HPP UMKM Berbasis Suara Jawa & Scan Nota",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PawonAI",
  },
  icons: {
    apple: "/apple-touch-icon.png",
    icon: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#eef3f9",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <PwaRegister />
        <QueryProvider>
          <PawonaiProvider>{children}</PawonaiProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
