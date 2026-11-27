"use client";

import { ArrowRight, Clipboard } from "@/components/ui/icons";

interface UrlBarProps {
  /** Identifiant du champ : chaque onglet a le sien. */
  id: string;
  label: string;
  placeholder: string;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
}

export function UrlBar({ id, label, placeholder, value, busy, onChange, onSubmit }: UrlBarProps) {
  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return;
      onChange(text);
      onSubmit(text);
    } catch {
      // Accès au presse-papiers refusé : l'utilisateur collera avec Cmd+V.
      document.getElementById(id)?.focus();
    }
  }

  return (
    <form
      className="pg-bar glass rise"
      style={{ "--i": 2 } as React.CSSProperties}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(value);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        className="input"
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={busy}
        required
      />
      <div className="pg-bar-actions">
        <button type="button" className="btn btn-glass btn-sm" onClick={paste} disabled={busy}>
          Coller
          <span className="ar">
            <Clipboard />
          </span>
        </button>
        <button type="submit" className="btn btn-solid" disabled={busy || !value.trim()}>
          {busy ? "Analyse…" : "Analyser"}
          <span className="ar">{busy ? <span className="pg-spin" aria-hidden="true" /> : <ArrowRight />}</span>
        </button>
      </div>
    </form>
  );
}
