"use client";

import { useSyncExternalStore } from "react";

import { extractSharedUrl, type IncomingLink, tabForSharedUrl } from "./share";

/**
 * L'adresse de la page vue comme une source externe (useSyncExternalStore) :
 * l'onglet vient du fragment (#image), le lien partagé des paramètres (?url=, ?text=).
 * Côté serveur et pendant l'hydratation, on renvoie les valeurs neutres : pas de décalage.
 */

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
}

/** history.replaceState ne déclenche aucun événement : on prévient nous-mêmes les abonnés. */
export function replaceLocation(url: string) {
  window.history.replaceState(null, "", url);
  for (const listener of listeners) listener();
}

export function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
}

export interface SharedLink {
  tab: "video" | "image";
  link: IncomingLink;
}

// Lu une seule fois au chargement : la valeur reste stable même après le nettoyage de l'adresse.
let shared: SharedLink | null | undefined;

function readShared(): SharedLink | null {
  if (shared === undefined) {
    const url = extractSharedUrl(new URLSearchParams(window.location.search));
    shared = url ? { tab: tabForSharedUrl(url), link: { url, id: Date.now() } } : null;
  }
  return shared;
}

const noSubscription = () => () => {};

/** Lien reçu par le partage du téléphone (share_target), ou null. */
export function useSharedLink(): SharedLink | null {
  return useSyncExternalStore(noSubscription, readShared, () => null);
}
