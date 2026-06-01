import { describe, it, expect, vi, beforeEach } from "vitest";
import type { HealthResponse } from "@/lib/api-client";

// api-client imports `server-only` — mocked in __mocks__/server-only.ts via vitest alias

describe("fetchHealth", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns parsed health data on a successful response", async () => {
    const mockHealth: HealthResponse = {
      status: "ok",
      version: "0.1.0",
      environment: "development",
    };

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockHealth,
    } as Response);

    const { fetchHealth } = await import("@/lib/api-client");
    const result = await fetchHealth();

    expect(result.status).toBe("ok");
    expect(result.version).toBe("0.1.0");
    expect(result.environment).toBe("development");
  });

  it("calls the correct endpoint URL", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: "ok", version: "0.1.0", environment: "test" }),
    } as Response);

    const { fetchHealth } = await import("@/lib/api-client");
    await fetchHealth();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/health"),
      expect.any(Object)
    );
  });

  it("throws when the API returns a non-OK status", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
    } as Response);

    const { fetchHealth } = await import("@/lib/api-client");
    await expect(fetchHealth()).rejects.toThrow("503");
  });
});
