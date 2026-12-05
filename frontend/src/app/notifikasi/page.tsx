"use client";

import { useRouter } from "next/navigation";
import { NotificationScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function NotifikasiPage() {
  const router = useRouter();
  const {
    notifications,
    setNotifications,
    wsStatus,
    reminders,
    setReminders,
    addReminder,
    triggerReminderNow,
    showToast,
    requestConfirm,
  } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <NotificationScreen
        notifications={notifications}
        wsStatus={wsStatus}
        reminders={reminders}
        onToggleReminder={(id) =>
          setReminders((prev) =>
            prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r))
          )
        }
        onTriggerReminder={triggerReminderNow}
        onDeleteReminder={(id) => {
          setReminders((prev) => prev.filter((r) => r.id !== id));
          showToast("Pengingat dihapus");
        }}
        onAddReminder={(title, time, repeat) => {
          addReminder(title, time, repeat, "/belanja");
          showToast(`Pengingat "${title}" (${time}) aktif`);
        }}
        onUpdateReminder={(id, title, time, repeat) => {
          setReminders((prev) =>
            prev.map((r) => (r.id === id ? { ...r, title, time, repeat } : r))
          );
          showToast(`Pengingat "${title}" diperbarui`);
        }}
        onBack={() =>
          typeof window !== "undefined" && window.history.length > 1
            ? router.back()
            : router.push("/")
        }
        onMarkAllRead={() => {
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          showToast("Semua notifikasi ditandai terbaca");
        }}
        onToggleRead={(id) =>
          setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
          )
        }
        onDelete={(id) =>
          requestConfirm("Hapus Notifikasi?", "Notifikasi ini akan dihapus permanen.", "Hapus", () => {
            setNotifications((prev) => prev.filter((n) => n.id !== id));
            showToast("Notifikasi dihapus");
          })
        }
        onSelect={(notif) => {
          if (!notif.read) {
            setNotifications((prev) =>
              prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
            );
          }
          router.push(`/notifikasi/${notif.id}`);
        }}
      />
    </AppPageTemplate>
  );
}
