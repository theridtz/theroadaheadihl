import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingIncludes: { "/catalogue.js": ["./fixtures/catalogue.js"] },
  async rewrites() { return { beforeFiles: [{ source: "/", destination: "/index.html" }], afterFiles: [], fallback: [] }; },
  async headers() { return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "X-Frame-Options", value: "SAMEORIGIN" }] }]; }
};
export default config;
