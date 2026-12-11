import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Self-contained server in .next/standalone, used by the Dockerfile.
  output: "standalone",
  // Served at a sub-path (e.g. /widget13/) behind the ocean-plugin nginx; set in the Dockerfile.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
};

export default nextConfig;
