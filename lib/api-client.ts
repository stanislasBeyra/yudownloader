import type { ApiError, MediaInfo } from "@/lib/downloader/types";
import type { ScanResult } from "@/lib/images/types";

/** Appels du navigateur vers les route handlers locaux. */

export class ApiRequestError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiRequestError("Le serveur local ne répond pas. Est-il toujours lancé ?");
  }

  if (response.status === 204) return undefined as T;

  const body = (await response.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!response.ok || body === null) {
    throw new ApiRequestError(body?.error ?? `Erreur inattendue (${response.status}).`);
  }
  return body;
}

const json = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  info: (url: string, signal?: AbortSignal) =>
    request<MediaInfo>("/api/info", { ...json({ url }), signal }),

  startDownload: (url: string, optionId: string) =>
    request<{ id: string }>("/api/download", json({ url, optionId })),

  cancelDownload: (id: string) =>
    request<void>(`/api/download/${encodeURIComponent(id)}`, { method: "DELETE" }),

  engineVersion: () => request<{ version: string }>("/api/engine"),

  updateEngine: () => request<{ version: string; log: string }>("/api/engine", json({})),

  eventsUrl: (id: string) => `/api/download/${encodeURIComponent(id)}/events`,
  fileUrl: (id: string) => `/api/download/${encodeURIComponent(id)}/file`,

  /* ---------- Images ---------- */

  scanImages: (url: string, signal?: AbortSignal) =>
    request<ScanResult>("/api/images/scan", { ...json({ url }), signal }),

  createZip: (urls: string[], ref: string, name: string) =>
    request<{ id: string }>("/api/images/zip", json({ urls, ref, name })),

  imageProxyUrl: (url: string, ref: string) => `/api/images/proxy?${new URLSearchParams({ url, ref })}`,
  imageFileUrl: (url: string, ref: string) => `/api/images/file?${new URLSearchParams({ url, ref })}`,
  zipUrl: (id: string) => `/api/images/zip/${encodeURIComponent(id)}`,
};

/** Déclenche l'enregistrement par le navigateur sans quitter la page (Content-Disposition: attachment). */
export function triggerSave(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = "";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
