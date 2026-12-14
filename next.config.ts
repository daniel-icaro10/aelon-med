import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dados clínicos são sempre lidos por requisição: sem Cache Components.
  cacheComponents: false,
  serverExternalPackages: ["pdfkit"],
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
