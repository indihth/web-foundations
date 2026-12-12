import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const prodExtensions = ["ts", "tsx", "js", "jsx"];
const pageExtensions = isDev
  ? [...prodExtensions, "dev.ts", "dev.tsx"]
  : prodExtensions;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["127.0.0.1"],
  pageExtensions,
  async rewrites() {
    return [
      { source: "/example", destination: "/example/index.html" },
      { source: "/example/", destination: "/example/index.html" },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
