import { getSecurityHeaders } from "./lib/security-headers.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure source maps are excluded from client bundle serving in production (#761)
  productionBrowserSourceMaps: false,
  webpack: (config, { isServer }) => {
    if (isServer) {
      // msw v3 does not export ./browser for Node; the mock worker only ever
      // starts in the browser (MockApiBootstrap), so stub it out of SSR.
      config.resolve.alias = {
        ...config.resolve.alias,
        "msw/browser": false,
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: getSecurityHeaders(),
      },
    ];
  },
};

export default nextConfig;
