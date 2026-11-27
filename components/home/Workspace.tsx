"use client";

import { useEffect, useRef } from "react";

import { VideoDownloader } from "@/components/downloader/Downloader";
import { ImageDownloader } from "@/components/images/ImageDownloader";
import { Film, Picture } from "@/components/ui/icons";
import { replaceLocation, useHash, useSharedLink } from "@/lib/location-store";

type Tab = "video" | "image";

const TABS: Array<{ id: Tab; label: string; Icon: typeof Film }> = [
  { id: "video", label: "Vidéo", Icon: Film },
  { id: "image", label: "Image", Icon: Picture },
];

const COPY: Record<Tab, { word: string; rest: string; lead: string }> = {
  video: {
    word: "gardez",
    rest: "la vidéo.",
    lead: "YouTube, TikTok, Facebook, Instagram, X et des centaines d'autres sites. En MP4 jusqu'à la 4K, ou en MP3.",
  },
  image: {
    word: "gardez",
    rest: "les images.",
    lead: "Le lien d'une page : toutes ses images, à cocher puis à télécharger. Le lien d'une image : elle seule.",
  },
};

/**
 * Page principale : en-tête commun et deux onglets.
 * Les deux panneaux restent montés (seul l'inactif est masqué) : un téléchargement
 * vidéo en cours continue pendant qu'on parcourt des images, et inversement.
 */
export function Workspace() {
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ video: null, image: null });

  // L'onglet est gardé dans l'adresse (#image) : un rechargement ou un favori y ramène.
  const tab: Tab = useHash() === "#image" ? "image" : "video";

  // Un lien partagé depuis une autre app (?url=… ou ?text=…) ouvre le bon onglet et lance
  // l'analyse ; on retire ensuite les paramètres de l'adresse pour qu'un rechargement ne la relance pas.
  const incoming = useSharedLink();
  useEffect(() => {
    if (incoming && window.location.search) replaceLocation(incoming.tab === "image" ? "/#image" : "/");
  }, [incoming]);

  function select(next: Tab, focus = false) {
    replaceLocation(next === "image" ? "#image" : window.location.pathname);
    if (focus) tabRefs.current[next]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const index = TABS.findIndex((t) => t.id === tab);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (index + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    select(TABS[next].id, true);
  }

  const copy = COPY[tab];

  return (
    <main id="contenu" className="pg-page">
      <section className="pg-hero" aria-labelledby="yd-title">
        <span className="status glass pill rise">
          <span className="dot" aria-hidden="true" />
          Tout reste sur votre machine
        </span>

        <h1 id="yd-title" className="h1 rise" style={{ "--i": 1 } as React.CSSProperties}>
          <span className="light">Collez le lien,</span> <span className="bold pg-word">{copy.word}</span>{" "}
          <span className="light pg-swap" key={tab}>
            {copy.rest}
          </span>
        </h1>

        <p className="lead rise pg-swap" key={`lead-${tab}`} style={{ "--i": 1 } as React.CSSProperties}>
          {copy.lead}
        </p>

        <div className="pg-tabs glass pill rise" role="tablist" aria-label="Type de contenu" onKeyDown={onKeyDown} style={{ "--i": 2 } as React.CSSProperties}>
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              className="pg-tab"
              onClick={() => select(id)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      </section>

      <div id="panel-video" role="tabpanel" aria-labelledby="tab-video" hidden={tab !== "video"}>
        <VideoDownloader incoming={incoming?.tab === "video" ? incoming.link : null} />
      </div>
      <div id="panel-image" role="tabpanel" aria-labelledby="tab-image" hidden={tab !== "image"}>
        <ImageDownloader incoming={incoming?.tab === "image" ? incoming.link : null} />
      </div>
    </main>
  );
}
