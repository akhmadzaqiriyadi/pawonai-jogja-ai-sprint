"use client";

import { useRouter } from "next/navigation";
import { LiquidToast } from "@/components/molecules";
import { AiCopilotChat } from "@/components/organisms";
import { usePawonai } from "@/context/PawonaiContext";
import styles from "@/styles/pawonai.module.css";

export default function ScanPage() {
  const router = useRouter();
  const { toast } = usePawonai();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <main className={styles.stage}>
      <LiquidToast message={toast} />
      <AiCopilotChat onBack={handleBack} />
    </main>
  );
}
