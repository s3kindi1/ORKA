import "server-only";

// API_INTERNAL_URL is server-side only — never NEXT_PUBLIC_.
// The browser never sees this variable; it is consumed by Next.js server code only.
const API_BASE = process.env.API_INTERNAL_URL ?? "http://localhost:8000";

export interface HealthResponse {
  status: string;
  version: string;
  environment: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/v1/health`, {
    cache: "no-store",
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    throw new Error(`Health check returned ${res.status}`);
  }

  return res.json() as Promise<HealthResponse>;
}
