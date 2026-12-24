import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Für das Image: nur, was der Server wirklich braucht (Dockerfile).
  output: "standalone",
  // AGENTS.md wird von Hand gepflegt; Next soll dort keine eigenen Blöcke einfügen.
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  // Schaltet /_next/image ab: Die App nutzt es nicht, und src/proxy.ts prüft es nicht.
  images: { unoptimized: true },
  // Argumente von Server Actions (Formulareingaben) nicht ins Protokoll schreiben.
  logging: { serverFunctions: false },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
