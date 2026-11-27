import "server-only";

import { randomUUID } from "node:crypto";

/**
 * Sélections d'images en attente d'archivage.
 *
 * Le navigateur ne sait pas enregistrer la réponse d'un POST comme un téléchargement
 * en flux. On enregistre donc la sélection (POST), puis le navigateur ouvre
 * GET /api/images/zip/:id, qui construit le ZIP au fil de l'eau sans rien écrire sur disque.
 */

export const MAX_BUNDLE_IMAGES = 1000;
const BUNDLE_TTL_MS = 15 * 60 * 1000;

export interface Bundle {
  urls: string[];
  referer: string | null;
  name: string;
  createdAt: number;
}

const g = globalThis as typeof globalThis & { __ydBundles?: Map<string, Bundle> };
const bundles: Map<string, Bundle> = (g.__ydBundles ??= new Map());

function sweep() {
  const now = Date.now();
  for (const [id, bundle] of bundles) {
    if (now - bundle.createdAt > BUNDLE_TTL_MS) bundles.delete(id);
  }
}

export function createBundle(urls: string[], referer: string | null, name: string): string {
  sweep();
  const id = randomUUID();
  bundles.set(id, { urls, referer, name, createdAt: Date.now() });
  return id;
}

export function getBundle(id: string): Bundle | null {
  sweep();
  return bundles.get(id) ?? null;
}
