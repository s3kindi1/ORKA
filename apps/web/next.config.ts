import type { NextConfig } from "next";

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",

  // Proxy all /api/* requests to the FastAPI backend.
  // The browser calls /api/v1/... (same-origin); Next.js rewrites to the API.
  // This means the browser NEVER needs the FastAPI URL — it stays server-side.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_INTERNAL_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
