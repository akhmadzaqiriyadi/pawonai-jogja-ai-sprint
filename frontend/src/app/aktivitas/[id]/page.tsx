"use client";

import { useRouter } from "next/navigation";
import { ActivityDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function ActivityDetailPage() {
  const router = useRouter();
  const { logs, setLogs, requestConfirm, showToast } = usePawonai();

  return (
    <DetailPageTemplate
      title="Detail Aktivitas"
      notFoundMessage="Aktivitas tidak ditemukan."
      fallbackHref="/aktivitas"
      renderContent={(id, handleBack) => {
        const activity = logs.find((l) => l.id === id);
        return activity ? (
          <ActivityDetailScreen
            activity={activity}
            onBack={handleBack}
            onDelete={(targetId) => {
              requestConfirm(
                "Hapus Aktivitas",
                `Hapus catatan "${activity.title}" dari riwayat?`,
                "Hapus",
                () => {
                  setLogs((prev) => prev.filter((item) => item.id !== targetId));
                  showToast("Catatan aktivitas dihapus");
                  router.replace("/aktivitas");
                }
              );
            }}
          />
        ) : null;
      }}
    />
  );
}
