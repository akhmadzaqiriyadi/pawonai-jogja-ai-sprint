"use client";

import { useRouter } from "next/navigation";
import { ActivityScreen } from "@/components/organisms";
import { AppPageTemplate } from "@/components/templates";
import { usePawonai } from "@/context/PawonaiContext";

export default function AktivitasPage() {
  const router = useRouter();
  const { logs } = usePawonai();

  return (
    <AppPageTemplate hideChrome>
      <ActivityScreen
        logs={logs}
        onBack={() => router.back()}
        onSelect={(log) => router.push(`/aktivitas/${log.id}`)}
      />
    </AppPageTemplate>
  );
}
