import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // cho phép build thử ra thư mục khác khi đang chạy dev (NEXT_DIST_DIR=.next-build)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@googleapis/sheets", "@googleapis/drive", "google-auth-library"],
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      // pptxgenjs có nhánh import("node:fs"/"node:https") chỉ chạy trên Node: bỏ qua ở bundle trình duyệt
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:(fs|https|path|os)$/, (r: { request: string }) => {
          r.request = r.request.replace(/^node:/, "");
        }),
      );
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, https: false, path: false, os: false };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
