export interface HealthStatus {
  success: boolean;
  service: string;
  status: string;
  database: string;
  version: string;
  timestamp: string;
}

export function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) {
    return "";
  }
  return configured.replace(/\/+$/, "");
}

export async function fetchBackendHealth(): Promise<HealthStatus> {
  const baseUrl = resolveApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/v1/health`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }

  return (await res.json()) as HealthStatus;
}
