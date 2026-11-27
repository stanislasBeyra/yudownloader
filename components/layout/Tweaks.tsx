"use client";

import { setPrefs, usePrefs, type ThemePref } from "@/lib/preferences";

/** Panneau de réglages d'affichage du style Glass : thème et mouvement. */
export function Tweaks() {
  const { theme, motion } = usePrefs();

  return (
    <details className="tweaks glass">
      <summary>Réglages</summary>
      <div className="tw-body">
        <label>
          Thème
          <select
            className="input pg-select"
            value={theme}
            onChange={(e) => setPrefs({ theme: e.target.value as ThemePref })}
          >
            <option value="system">Système</option>
            <option value="dark">Sombre</option>
            <option value="light">Clair</option>
          </select>
        </label>
        <label>
          Mouvement
          <input type="checkbox" checked={motion} onChange={(e) => setPrefs({ motion: e.target.checked })} />
        </label>
      </div>
    </details>
  );
}
