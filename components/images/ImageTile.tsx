"use client";

import { memo } from "react";

import { Check, External } from "@/components/ui/icons";
import type { FoundImage } from "@/lib/images/types";

export type TileState = { status: "loading" } | { status: "ok"; width: number; height: number } | { status: "broken" };

interface ImageTileProps {
  image: FoundImage;
  src: string;
  selected: boolean;
  state: TileState;
  onToggle: (url: string) => void;
  onLoad: (url: string, width: number, height: number) => void;
  onError: (url: string) => void;
}

/** Extension affichée sur la vignette (JPG, PNG, SVG…), déduite de l'URL. */
function typeLabel(url: string): string {
  try {
    const ext = /\.([a-z0-9]{2,5})$/i.exec(new URL(url).pathname)?.[1];
    return ext ? ext.toUpperCase().replace("JPEG", "JPG") : "";
  } catch {
    return "";
  }
}

export const ImageTile = memo(function ImageTile({ image, src, selected, state, onToggle, onLoad, onError }: ImageTileProps) {
  const name = image.alt || image.url.split("/").pop()?.split("?")[0] || "image";
  const label = typeLabel(image.url);

  return (
    <li className={`pg-tile${selected ? " is-on" : ""}${state.status === "loading" ? " is-loading" : ""}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`${selected ? "Retirer" : "Ajouter"} : ${name}`}
        className="pg-tile-hit"
        onClick={() => onToggle(image.url)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- images externes servies par le proxy local */}
        <img
          src={src}
          alt={image.alt ?? ""}
          loading="lazy"
          decoding="async"
          onLoad={(e) => onLoad(image.url, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
          onError={() => onError(image.url)}
        />
        <span className="pg-tile-check" aria-hidden="true">
          {selected && <Check size={14} />}
        </span>
      </button>
      <div className="pg-tile-meta">
        <span>{state.status === "ok" ? `${state.width} × ${state.height}` : "…"}</span>
        <span className="pg-tile-actions">
          {label && <span className="pg-tile-type">{label}</span>}
          <a href={image.url} target="_blank" rel="noopener noreferrer" className="pg-tile-open" aria-label={`Ouvrir l'original : ${name}`}>
            <External size={14} />
          </a>
        </span>
      </div>
    </li>
  );
});
