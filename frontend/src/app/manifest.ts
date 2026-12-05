import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PawonAI — Asisten Dapur & HPP UMKM",
    short_name: "PawonAI",
    description: "Catat belanja pasar pakai suara Jawa/nota foto, hitung HPP & margin otomatis.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef3f9",
    theme_color: "#083d62",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
