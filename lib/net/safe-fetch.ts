import "server-only";

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http, { type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { isIP } from "node:net";
import { Readable, Transform } from "node:stream";
import zlib from "node:zlib";

import { isPrivateIp, validateMediaUrl } from "@/lib/downloader/url";

/**
 * Requêtes HTTP sortantes vers des adresses fournies par l'utilisateur ou par une page.
 *
 * Pourquoi pas `fetch` : on veut vérifier l'adresse IP *au moment de la connexion*.
 * Contrôler seulement le nom d'hôte laisse passer un domaine public qui résout vers
 * 127.0.0.1 ou 192.168.x.x (DNS rebinding). Ici, la fonction `lookup` refuse toute IP
 * privée, et chaque redirection est revalidée.
 */

const MAX_REDIRECTS = 5;
/**
 * Identité honnête, volontairement sans « Mozilla ».
 * Se faire passer pour Chrome est contre-productif : les protections anti-robots (Akamai,
 * Cloudflare…) comparent ce nom à l'empreinte TLS réelle du client et, en cas d'écart,
 * font attendre la requête indéfiniment. Constaté sur un grand site sportif : 20 s de
 * blocage avec un nom de navigateur, réponse en 0,2 s avec ce nom-ci.
 */
const USER_AGENT = "YouDownloader/1.0 (outil personnel)";

export class SafeFetchError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    // Une exception levée ici ne remonterait pas à la requête, qui resterait bloquée
    // jusqu'au délai maximal : on la transforme en erreur de résolution.
    try {
      const list = addresses as LookupAddress[];
      if (list.length === 0 || list.some((a) => isPrivateIp(a.address))) {
        return callback(new SafeFetchError("Cette adresse pointe vers le réseau local : refusée.", 403), "", 4);
      }
      if (options.all) return callback(null, list as never, 4);
      return callback(null, list[0].address, list[0].family);
    } catch (cause) {
      return callback(cause instanceof Error ? cause : new Error(String(cause)), "", 4);
    }
  });
};

export interface SafeResponse {
  url: string;
  status: number;
  headers: IncomingHttpHeaders;
  contentType: string;
  contentLength: number | null;
  body: Readable;
}

interface SafeFetchOptions {
  accept?: string;
  referer?: string;
  timeoutMs?: number;
  /** Taille maximale du corps décompressé ; au-delà, le flux est coupé avec une erreur. */
  maxBytes?: number;
  signal?: AbortSignal;
}

function requestOnce(url: URL, opts: SafeFetchOptions): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        lookup: isIP(url.hostname) ? undefined : safeLookup,
        headers: {
          "user-agent": USER_AGENT,
          accept: opts.accept ?? "*/*",
          "accept-language": "fr-FR,fr;q=0.9,en;q=0.8",
          "accept-encoding": "gzip, deflate, br",
          ...(opts.referer ? { referer: opts.referer } : {}),
        },
        timeout: opts.timeoutMs ?? 20_000,
        signal: opts.signal,
      },
      resolve,
    );
    req.on("timeout", () => req.destroy(new SafeFetchError("Le site met trop de temps à répondre.", 504)));
    req.on("error", reject);
    req.end();
  });
}

function decode(res: IncomingMessage): Readable {
  const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
  if (encoding === "gzip" || encoding === "x-gzip") return res.pipe(zlib.createGunzip());
  if (encoding === "deflate") return res.pipe(zlib.createInflate());
  if (encoding === "br") return res.pipe(zlib.createBrotliDecompress());
  return res;
}

function limit(stream: Readable, maxBytes: number): Readable {
  let seen = 0;
  const guard = new Transform({
    transform(chunk: Buffer, _enc, done) {
      seen += chunk.length;
      if (seen > maxBytes) return done(new SafeFetchError("Fichier trop volumineux.", 413));
      done(null, chunk);
    },
  });
  stream.on("error", (err) => guard.destroy(err));
  return stream.pipe(guard);
}

export async function safeFetch(rawUrl: string, opts: SafeFetchOptions = {}): Promise<SafeResponse> {
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = validateMediaUrl(current);
    if (!check.ok) throw new SafeFetchError(check.error, 400);
    const url = new URL(check.url);

    // Une IP écrite en clair ne passe pas par lookup : validateMediaUrl l'a déjà refusée si elle est privée.
    let res: IncomingMessage;
    try {
      res = await requestOnce(url, opts);
    } catch (err) {
      if (err instanceof SafeFetchError) throw err;
      throw new SafeFetchError("Impossible de joindre ce site.", 502);
    }

    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    if (status >= 300 && status < 400 && location) {
      res.resume();
      current = new URL(location, url).toString();
      continue;
    }

    const length = Number(res.headers["content-length"]);
    const contentLength = Number.isFinite(length) && length >= 0 ? length : null;
    if (opts.maxBytes && contentLength !== null && contentLength > opts.maxBytes && !res.headers["content-encoding"]) {
      res.resume();
      throw new SafeFetchError("Fichier trop volumineux.", 413);
    }

    const decoded = decode(res);
    return {
      url: url.toString(),
      status,
      headers: res.headers,
      contentType: String(res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase(),
      contentLength: res.headers["content-encoding"] ? null : contentLength,
      body: opts.maxBytes ? limit(decoded, opts.maxBytes) : decoded,
    };
  }

  throw new SafeFetchError("Trop de redirections.", 508);
}

/** Lit tout le corps en mémoire (pages HTML uniquement : la taille est plafonnée par maxBytes). */
export async function readAll(body: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of body) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}
