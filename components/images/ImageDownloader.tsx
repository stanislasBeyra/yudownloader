"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import { UrlBar } from "@/components/downloader/UrlBar";
import { Alert, ArrowDown } from "@/components/ui/icons";
import { api, triggerSave } from "@/lib/api-client";
import type { ScanResult } from "@/lib/images/types";
import type { IncomingLink } from "@/lib/share";

import { ImageTile, type TileState } from "./ImageTile";

/**
 * Onglet Image : une page web → toutes ses images, à cocher ;
 * un lien direct vers une image → cette image seule.
 * Une image sélectionnée part telle quelle, plusieurs partent dans un ZIP.
 */
export function ImageDownloader({ incoming = null }: { incoming?: IncomingLink | null }) {
  const [url, setUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [states, setStates] = useState<Record<string, TileState>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const abort = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: "start" });
  }, [result]);

  // Lien partagé depuis une autre app : on le saisit et on lance l'analyse.
  const onIncoming = useEffectEvent((link: IncomingLink) => {
    setUrl(link.url);
    void scan(link.url);
  });
  useEffect(() => {
    if (!incoming) return;
    // Différé d'un tick et annulé au démontage : une seule analyse, même en mode strict.
    const timer = setTimeout(() => onIncoming(incoming), 0);
    return () => clearTimeout(timer);
  }, [incoming]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function scan(rawUrl: string) {
    const value = rawUrl.trim();
    if (!value) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;

    setScanning(true);
    setError(null);
    setResult(null);
    setStates({});
    setNotice(null);

    try {
      const scanned = await api.scanImages(value, controller.signal);
      if (scanned.images.length === 0) {
        setError("Aucune image trouvée dans cette page. Elle les charge peut-être avec JavaScript après l'affichage.");
        return;
      }
      setResult(scanned);
      // Tout est coché au départ : on décoche ce qu'on ne veut pas.
      setSelected(new Set(scanned.images.map((i) => i.url)));
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      if (abort.current === controller) setScanning(false);
    }
  }

  const toggle = useCallback((imageUrl: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(imageUrl)) next.delete(imageUrl);
      else next.add(imageUrl);
      return next;
    });
  }, []);

  const onLoad = useCallback((imageUrl: string, width: number, height: number) => {
    setStates((s) => ({ ...s, [imageUrl]: { status: "ok", width, height } }));
  }, []);

  // Un lien qui ne renvoie pas une image (page HTML, 404, accès refusé) est retiré de la galerie.
  const onError = useCallback((imageUrl: string) => {
    setStates((s) => ({ ...s, [imageUrl]: { status: "broken" } }));
    setSelected((current) => {
      if (!current.has(imageUrl)) return current;
      const next = new Set(current);
      next.delete(imageUrl);
      return next;
    });
  }, []);

  const visible = useMemo(
    () => (result ? result.images.filter((i) => states[i.url]?.status !== "broken") : []),
    [result, states],
  );
  const brokenCount = result ? result.images.length - visible.length : 0;
  const chosen = visible.filter((i) => selected.has(i.url));

  async function download() {
    if (!result || chosen.length === 0) return;
    setSaving(true);
    try {
      if (chosen.length === 1) {
        triggerSave(api.imageFileUrl(chosen[0].url, result.pageUrl));
        setNotice("L'image part dans votre dossier Téléchargements.");
      } else {
        const name = result.title ?? new URL(result.pageUrl).hostname;
        const { id } = await api.createZip(
          chosen.map((i) => i.url),
          result.pageUrl,
          name,
        );
        triggerSave(api.zipUrl(id));
        setNotice(`Archive de ${chosen.length} images en préparation : le téléchargement démarre dans le navigateur.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const allSelected = visible.length > 0 && chosen.length === visible.length;

  return (
    <>
      <div className="pg-tool">
        <UrlBar
          id="yd-image-url"
          label="Lien de la page ou de l'image"
          placeholder="Collez le lien d'une page web ou d'une image…"
          value={url}
          busy={scanning}
          onChange={setUrl}
          onSubmit={scan}
        />

        {error && (
          <div className="pg-alert rise" role="alert">
            <Alert />
            <span>{error}</span>
          </div>
        )}
      </div>

      {result && (
        <section className="pg-result" ref={resultRef} aria-labelledby="yd-gallery-title">
          <div className="pg-gallery-head glass rise">
            <div className="pg-meta">
              <div className="pg-tags">
                <span className="tag">{result.kind === "image" ? "Image seule" : "Page web"}</span>
                <span className="tag">{new URL(result.pageUrl).hostname.replace(/^www\./, "")}</span>
              </div>
              <h2 id="yd-gallery-title" className="pg-title">
                {result.title ?? "Images trouvées"}
              </h2>
              <p className="pg-sub" aria-live="polite">
                {visible.length} image{visible.length > 1 ? "s" : ""}
                {brokenCount > 0 && ` · ${brokenCount} lien${brokenCount > 1 ? "s" : ""} sans image masqué${brokenCount > 1 ? "s" : ""}`}
                {result.truncated && " · page limitée aux 1 000 premières images"}
              </p>
            </div>
          </div>

          <ul className="pg-grid" aria-label="Images de la page">
            {visible.map((image) => (
              <ImageTile
                key={image.url}
                image={image}
                src={api.imageProxyUrl(image.url, result.pageUrl)}
                selected={selected.has(image.url)}
                state={states[image.url] ?? { status: "loading" }}
                onToggle={toggle}
                onLoad={onLoad}
                onError={onError}
              />
            ))}
          </ul>

          <div className="pg-gallery-bar glass">
            <button
              type="button"
              className="chip"
              onClick={() => setSelected(allSelected ? new Set() : new Set(visible.map((i) => i.url)))}
              disabled={visible.length === 0}
              aria-label={allSelected ? "Tout décocher" : "Tout cocher"}
            >
              {allSelected ? "Aucune" : "Toutes"}
            </button>
            <span className="pg-count">
              <b>{chosen.length}</b> / {visible.length}
              <span className="pg-count-label"> sélectionnée{chosen.length > 1 ? "s" : ""}</span>
            </span>
            <button type="button" className="btn btn-solid" onClick={download} disabled={saving || chosen.length === 0}>
              <span>
                Télécharger{chosen.length > 1 && <span className="pg-hide-sm"> le ZIP</span>}
              </span>
              <span className="ar">{saving ? <span className="pg-spin" aria-hidden="true" /> : <ArrowDown />}</span>
            </button>
          </div>
        </section>
      )}

      <div className="pg-toasts" role="status" aria-live="polite">
        {notice && <div className="toast">{notice}</div>}
      </div>
    </>
  );
}
