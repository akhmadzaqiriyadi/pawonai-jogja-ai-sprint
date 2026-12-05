"use client";

import { Suspense, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { SubScreenHeader } from "@/components/molecules";
import { AppPageTemplate } from "@/components/templates/AppPageTemplate";

interface DetailPageTemplateProps {
  title: string;
  notFoundMessage?: string;
  isLoading?: boolean;
  fallbackHref?: string;
  renderContent: (id: string, handleBack: () => void) => ReactNode | null;
}

function DetailPageContent({
  title,
  notFoundMessage = "Data tidak ditemukan.",
  isLoading = false,
  fallbackHref = "/",
  renderContent,
}: DetailPageTemplateProps) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  const content = renderContent(id, handleBack);

  return (
    <AppPageTemplate hideChrome>
      {content ?? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SubScreenHeader title={title} onBack={handleBack} />
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "#08182e", padding: "12px 16px" }}>
            {isLoading ? "Memuat data..." : notFoundMessage}
          </div>
        </div>
      )}
    </AppPageTemplate>
  );
}

export function DetailPageTemplate(props: DetailPageTemplateProps) {
  return (
    <Suspense fallback={null}>
      <DetailPageContent {...props} />
    </Suspense>
  );
}
