"use client";

import { NotificationDetailScreen } from "@/components/organisms";
import { DetailPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function NotificationDetailPage() {
  const { showToast, requestConfirm, notifications, setNotifications } = usePawonai();

  return (
    <DetailPageTemplate
      title="Detail Notifikasi"
      notFoundMessage="Notifikasi tidak ditemukan."
      fallbackHref="/notifikasi"
      renderContent={(id, handleBack) => {
        const notification = notifications.find((n) => n.id === id);
        if (!notification) return null;
        return (
          <NotificationDetailScreen
            notification={notification}
            onBack={handleBack}
            onToggleRead={(notifId) =>
              setNotifications((prev) =>
                prev.map((n) => (n.id === notifId ? { ...n, read: !n.read } : n))
              )
            }
            onDelete={(notifId) =>
              requestConfirm(
                "Hapus Notifikasi?",
                "Notifikasi ini akan dihapus permanen.",
                "Hapus",
                () => {
                  setNotifications((prev) => prev.filter((n) => n.id !== notifId));
                  showToast("Notifikasi dihapus");
                  handleBack();
                }
              )
            }
          />
        );
      }}
    />
  );
}
