import { fetchHealth } from "@/lib/api-client";
import type { HealthResponse } from "@/lib/api-client";

async function getHealth(): Promise<{ data: HealthResponse | null; error: string | null }> {
  try {
    const data = await fetchHealth();
    return { data, error: null };
  } catch {
    return { data: null, error: "Could not reach API — is it running?" };
  }
}

export default async function Home() {
  const { data: health, error } = await getHealth();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-8">
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          ORKA Platform
        </h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">
          GCC Marketing Intelligence
        </p>
      </div>

      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          API Health
        </p>

        {health ? (
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd className="font-medium text-emerald-600">{health.status}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Version</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {health.version}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Environment</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {health.environment}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-rose-500">{error}</p>
        )}
      </div>
    </main>
  );
}
