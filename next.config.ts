import type { NextConfig } from "next";

// Cache Components is off on purpose: every WHOOP-facing route reads cookies
// per request and must never be prerendered or cached.
const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/card/[id]": ["./src/assets/fonts/**/*", "./public/art/**/*.png"],
  },
  images: {
    // Only the three demo cards on the landing page go through the image optimiser.
    localPatterns: [
      { pathname: "/api/card/summary", search: "?demo=steady" },
      { pathname: "/api/card/favourite", search: "?demo=steady" },
      { pathname: "/api/card/hardest", search: "?demo=steady" },
    ],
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
