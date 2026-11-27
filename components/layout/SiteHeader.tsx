"use client";

import { useEffect, useState } from "react";

import { Moon, Refresh, Sun } from "@/components/ui/icons";
import { LogoSymbol } from "@/components/ui/Logo";
import { api } from "@/lib/api-client";
import { setPrefs, useResolvedTheme } from "@/lib/preferences";

type EngineState =
  | { kind: "loading" }
  | { kind: "ok"; version: string }
  | { kind: "updating"; version: string | null }
  | { kind: "error"; message: string };

export function SiteHeader() {
  const shown = useResolvedTheme();
  const [engine, setEngine] = useState<EngineState>({ kind: "loading" });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .engineVersion()
      .then(({ version }) => alive && setEngine({ kind: "ok", version }))
      .catch((err: Error) => alive && setEngine({ kind: "error", message: err.message }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function update() {
    const before = engine.kind === "ok" ? engine.version : null;
    setEngine({ kind: "updating", version: before });
    try {
      const { version } = await api.updateEngine();
      setEngine({ kind: "ok", version });
      setNotice(version === before ? `Le moteur est déjà à jour (${version}).` : `Moteur mis à jour : ${version}.`);
    } catch (err) {
      setEngine(before ? { kind: "ok", version: before } : { kind: "error", message: (err as Error).message });
      setNotice((err as Error).message);
    }
  }

  const updating = engine.kind === "updating";

  return (
    <>
      <header className="nav-wrap site-header">
        <nav className="nav glass pill" aria-label="Barre principale">
          <a href="#contenu" className="brand" aria-label="YouDownloader, accueil">
            <LogoSymbol size={34} className="pg-logo" />
            <span className="pg-brand-name">
              <span className="light">You</span>
              <span className="bold">Downloader</span>
            </span>
          </a>

          <div className="nav-actions">
            <span className="pg-engine" aria-live="polite">
              <span className="pg-engine-label">Moteur</span>
              {engine.kind === "loading" && "…"}
              {engine.kind === "ok" && engine.version}
              {engine.kind === "updating" && "mise à jour…"}
              {engine.kind === "error" && "indisponible"}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={update}
              disabled={updating}
              aria-label="Mettre à jour le moteur de téléchargement"
              title="Mettre à jour le moteur"
            >
              {updating ? <span className="pg-spin" aria-hidden="true" /> : <Refresh />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPrefs({ theme: shown === "dark" ? "light" : "dark" })}
              aria-label={shown === "dark" ? "Passer en thème clair" : "Passer en thème sombre"}
              title="Changer de thème"
            >
              {shown === "dark" ? <Sun /> : <Moon />}
            </button>
          </div>
        </nav>
      </header>

      <div className="pg-toasts" role="status" aria-live="polite">
        {notice && <div className="toast">{notice}</div>}
      </div>
    </>
  );
}
