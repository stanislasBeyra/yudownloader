"use client";

import { useRef } from "react";

import { ArrowDown, Film, Note } from "@/components/ui/icons";
import type { DownloadOption } from "@/lib/downloader/types";
import { formatBytes } from "@/lib/format";

interface FormatPickerProps {
  options: DownloadOption[];
  selected: string | null;
  disabled: boolean;
  onSelect: (id: string) => void;
  onStart: () => void;
}

const GROUPS: Array<{ kind: DownloadOption["kind"]; title: string; Icon: typeof Film }> = [
  { kind: "video", title: "Vidéo", Icon: Film },
  { kind: "audio", title: "Audio seul", Icon: Note },
];

export function FormatPicker({ options, selected, disabled, onSelect, onStart }: FormatPickerProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Navigation au clavier d'un groupe radio : flèches pour changer, Entrée pour lancer.
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const index = Math.max(0, options.findIndex((o) => o.id === selected));
    const last = options.length - 1;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowDown" || e.key === "ArrowRight" ? Math.min(last, index + 1) : Math.max(0, index - 1);
    onSelect(options[next].id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${options[next].id}"]`)?.focus();
  }

  const chosen = options.find((o) => o.id === selected);

  return (
    <section className="pg-formats glass rise" style={{ "--i": 1 } as React.CSSProperties} aria-labelledby="yd-formats-title">
      <h2 id="yd-formats-title" className="sr-only">
        Choisir le format
      </h2>
      <div ref={listRef} role="radiogroup" aria-labelledby="yd-formats-title" onKeyDown={onKeyDown}>
        {GROUPS.map(({ kind, title, Icon }) => {
          const items = options.filter((o) => o.kind === kind);
          if (items.length === 0) return null;
          return (
            <div key={kind} className="pg-group">
              <div className="pg-group-head">
                <span className="label">{title}</span>
                <Icon />
              </div>
              {items.map((option) => {
                const checked = option.id === selected;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked || (!selected && option === options[0]) ? 0 : -1}
                    data-id={option.id}
                    className="pg-row"
                    disabled={disabled}
                    onClick={() => onSelect(option.id)}
                    onDoubleClick={onStart}
                  >
                    <span className="pg-radio" aria-hidden="true" />
                    <span className="pg-row-label">{option.label}</span>
                    <span className="pg-row-hint">{option.hint}</span>
                    <span className="pg-row-size">{option.approxSize ? `≈ ${formatBytes(option.approxSize)}` : ""}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="pg-formats-foot">
        <span className="pg-sub">{chosen ? `${chosen.label} · ${chosen.hint}` : "Choisissez une qualité."}</span>
        <button type="button" className="btn btn-solid" onClick={onStart} disabled={disabled || !chosen}>
          Télécharger
          <span className="ar">
            <ArrowDown />
          </span>
        </button>
      </div>
    </section>
  );
}
