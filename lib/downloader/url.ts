import { isIP } from "node:net";

/**
 * Validation des liens soumis par l'utilisateur.
 *
 * yt-dlp sait lire n'importe quelle page web (extracteur générique). On refuse
 * donc tout ce qui n'est pas une adresse publique en http(s) : sinon l'outil
 * pourrait servir à sonder le réseau local (SSRF) le jour où il est déployé.
 */

const MAX_URL_LENGTH = 2048;

const PRIVATE_HOSTNAMES = new Set(["localhost", "0.0.0.0", "[::]", "[::1]"]);

function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** Vrai pour une adresse IP locale, privée, de lien local ou non routable (v4 ou v6). */
export function isPrivateIp(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(ip);
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) {
    // IPv4 encapsulée (::ffff:127.0.0.1) : on juge l'IPv4.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (mapped) return isPrivateIPv4(mapped[1]);
    return (
      ip === "::" ||
      ip === "::1" ||
      ip.startsWith("fc") ||
      ip.startsWith("fd") ||
      ip.startsWith("fe8") ||
      ip.startsWith("fe9") ||
      ip.startsWith("fea") ||
      ip.startsWith("feb")
    );
  }
  return false;
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (PRIVATE_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  return isPrivateIp(host);
}

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

export function validateMediaUrl(input: unknown): UrlCheck {
  if (typeof input !== "string" || input.trim() === "") {
    return { ok: false, error: "Collez un lien de vidéo." };
  }

  const raw = input.trim();
  if (raw.length > MAX_URL_LENGTH) {
    return { ok: false, error: "Ce lien est trop long." };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: "Ce texte n'est pas un lien valide." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Seuls les liens http et https sont acceptés." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Les liens contenant des identifiants sont refusés." };
  }
  if (isPrivateHost(parsed.hostname)) {
    return { ok: false, error: "Les adresses locales ou privées sont refusées." };
  }

  return { ok: true, url: parsed.toString() };
}
