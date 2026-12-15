import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `next dev` only serves its JavaScript to localhost by default, so opening
  // the app from another device (e.g. http://10.0.3.252:3000) shows the page
  // but nothing works. Allow private-network addresses (dev only; production
  // builds are unaffected).
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.*.*.*", "*.local"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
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
