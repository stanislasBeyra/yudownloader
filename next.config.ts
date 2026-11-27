import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // youtube-dl-exec localise son binaire via __dirname : il ne doit pas être bundlé.
  serverExternalPackages: ["youtube-dl-exec"],
  partialPrefetching: true,
  // Outil privé : aucune réponse (pages, API, fichiers, images) ne doit être indexée.
  // L'en-tête couvre aussi ce que la balise <meta name="robots"> ne peut pas couvrir (fichiers, JSON, ZIP).
  headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" }],
      },
    ];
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
