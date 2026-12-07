import type { NextConfig } from "next";

// Cache Components is off on purpose: every WHOOP-facing route reads cookies
// per request and must never be prerendered or cached.
const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/card/[id]": ["./src/assets/fonts/**/*", "./public/art/**/*.png"],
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
