import { formatRp, type SaleRecord, type StoreProfile } from "@/types/pawonai";

export type ReportPeriodKey = "7d" | "30d" | "90d" | "all";

export const REPORT_PERIOD_DAYS: Record<Exclude<ReportPeriodKey, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/**
 * Filter sales transactions cleanly by trailing period window using ISO `createdAt`.
 */
export function filterSalesByPeriod(
  sales: SaleRecord[],
  period: ReportPeriodKey,
  nowMs: number = Date.now()
): SaleRecord[] {
  if (period === "all") return sales;
  const days = REPORT_PERIOD_DAYS[period];
  const cutoffMs = nowMs - days * 86_400_000;
  return sales.filter((sale) => {
    const ts = Date.parse(sale.createdAt);
    return !Number.isFinite(ts) || ts >= cutoffMs;
  });
}

/**
 * Format a clean thermal/WhatsApp receipt string for a POS or AI-recorded sale.
 */
export function buildSaleReceiptText(
  sale: SaleRecord,
  profile?: Pick<StoreProfile, "name" | "location">
): string {
  const storeTitle = profile?.name?.trim() || "PawonAI Warung";
  const locationLine = profile?.location?.trim() ? ` (${profile.location.trim()})` : "";
  const lines = sale.items.map(
    (it) => `- ${it.menuName} x${it.qty} = ${formatRp(Math.round(it.sellPrice * it.qty))}`
  );
  const sections = [
    `*STRUK ${storeTitle.toUpperCase()}*${locationLine}`,
    `Waktu: ${sale.time}`,
    "",
    ...lines,
    "",
    `*TOTAL: ${formatRp(sale.totalRevenue)}*`,
  ];
  if (sale.note?.trim()) {
    sections.push(`Catatan: ${sale.note.trim()}`);
  }
  sections.push("Terima kasih sudah berbelanja!");
  return sections.join("\n");
}
