import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Required for cPanel shared hosting (no Node.js server)
  output: "export",

  // Required when using <Image /> with static export
  images: {
    unoptimized: true,
  },

  // Optional: adds trailing slashes so /about/ resolves correctly on Apache
  trailingSlash: true,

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