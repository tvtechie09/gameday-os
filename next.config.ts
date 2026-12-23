import type { NextConfig } from "next";
import { isJpIsolatedPreview } from "./src/lib/demo/jp-preview-isolation";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    if (!isJpIsolatedPreview(process.env.VERCEL_ENV, process.env.VERCEL_GIT_COMMIT_REF, process.env.VERCEL)) return [];
    // Gate the dedicated external preview at build-time, without changing
    // normal application authentication or the admin middleware matcher.
    return {
      beforeFiles: [
        { source: "/", destination: "/demo/jp-denied" },
        { source: "/:path((?!demo/jp-sports(?:/|$)|demo/jp-denied(?:/|$)|_next/static(?:/|$)).*)", destination: "/demo/jp-denied" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=()" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" }
      ]
    }];
  }
};

export default nextConfig;
