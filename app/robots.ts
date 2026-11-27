import type { MetadataRoute } from "next";

/** Outil privé : tous les robots sont priés de ne rien explorer. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
