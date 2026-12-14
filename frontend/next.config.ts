
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.littledoveinvestment.com",
        pathname: "/storage/**",
      },
      {
        protocol: "https",
        hostname: "api.littledoveinvestment.com",
        pathname: "/storage/**",
      },
    ],
  },

  experimental: {
    webpackMemoryOptimizations: true,
  },

  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  compress: true,
};

export default nextConfig;
