import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/backup", destination: "/backup.html" },
      { source: "/privacy", destination: "/privacy.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value:
              "geolocation=(), microphone=(), camera=(self), payment=(), usb=()",
          },
        ],
      },
    ];
  },
  // Retried actions can carry tenant details in the previous form state.
  logging: { serverFunctions: false },
  experimental: {
    // A photo of a contract is up to 2.5 MB.
    serverActions: { bodySizeLimit: "3mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  outputFileTracingIncludes: {
    "{/invoices/*/image,/contracts/image}": [
      "node_modules/@fontsource/inter/files/inter-{latin,vietnamese}-{400,700}-normal.woff",
    ],
    "/contracts/image": ["public/logo.png"],
  },
  outputFileTracingExcludes: {
    // Both image exports only use Latin and Vietnamese .woff fonts.
    "{/invoices/*/image,/contracts/image}": [
      "node_modules/@fontsource/inter/files/*.woff2",
      "node_modules/@fontsource/inter/files/*-{100,200,300,500,600,800,900}-*",
      "node_modules/@fontsource/inter/files/*-italic.woff",
      "node_modules/@fontsource/inter/files/inter-{cyrillic,greek}*",
    ],
  },
};

export default nextConfig;
