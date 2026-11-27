import "server-only";

/**
 * Protection des routes API.
 *
 * Même en local, n'importe quel site ouvert dans le navigateur peut tenter
 * d'appeler http://localhost:3000/api/... (CSRF) ou se faire passer pour
 * localhost par DNS rebinding. On exige donc :
 *  - un en-tête Host connu ;
 *  - une origine identique à l'hôte pour les requêtes qui modifient l'état ;
 *  - un corps JSON (ce qui impose un preflight CORS, refusé par défaut).
 */

const DEFAULT_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function allowedHosts(): string[] {
  const extra = (process.env.ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return [...DEFAULT_HOSTS, ...extra];
}

function hostnameOf(hostHeader: string): string {
  // Retire le port, en tenant compte des adresses IPv6 entre crochets.
  if (hostHeader.startsWith("[")) return hostHeader.slice(0, hostHeader.indexOf("]") + 1);
  return hostHeader.split(":")[0];
}

export function guardRequest(request: Request, { mutating }: { mutating: boolean }): Response | null {
  const host = request.headers.get("host")?.toLowerCase();
  if (!host || !allowedHosts().includes(hostnameOf(host))) {
    return Response.json({ error: "Hôte non autorisé." }, { status: 403 });
  }

  if (!mutating) return null;

  const origin = request.headers.get("origin");
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return Response.json({ error: "Origine invalide." }, { status: 403 });
    }
    if (originHost !== host) {
      return Response.json({ error: "Origine non autorisée." }, { status: 403 });
    }
  }

  // DELETE déclenche déjà un preflight CORS ; seul POST peut être une requête « simple ».
  const contentType = request.headers.get("content-type") ?? "";
  if (request.method === "POST" && !contentType.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Le corps de la requête doit être en JSON." }, { status: 415 });
  }

  return null;
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}
