import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dados clínicos são sempre lidos por requisição: sem Cache Components.
  cacheComponents: false,
  serverExternalPackages: ["pdfkit"],
  experimental: {
    // O proxy (src/proxy.ts) passa por /api/exams e guarda o corpo em memória: o padrão de 10 MB
    // cortaria o upload. Cada arquivo vai até 25 MB e vários seguem numa só requisição.
    // Igual ao client_max_body_size global do nginx do CloudPanel (64M).
    proxyClientMaxBodySize: "64mb",
    // A tela Personalizar envia as imagens do papel timbrado (até 5 MB cada) por server action; o padrão é 1 MB.
    serverActions: { bodySizeLimit: "12mb" },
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
