"use client";

import { useSyncExternalStore } from "react";

import { PREFS_KEY } from "./prefs-boot";

/**
 * Préférences d'affichage propres à ce navigateur : thème et mouvement.
 * Stockées en localStorage (simple confort), appliquées sur <html>.
 */

export type ThemePref = "system" | "light" | "dark";

interface Prefs {
  theme: ThemePref;
  motion: boolean;
}

const KEY = PREFS_KEY;
const DEFAULTS: Prefs = { theme: "system", motion: true };

let current: Prefs = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function read(): Prefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      theme: parsed.theme === "light" || parsed.theme === "dark" ? parsed.theme : "system",
      motion: parsed.motion !== false,
    };
  } catch {
    return DEFAULTS;
  }
}

function apply(prefs: Prefs) {
  const root = document.documentElement;
  if (prefs.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", prefs.theme);
  root.classList.toggle("motion-off", !prefs.motion);
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  current = read();
  apply(current);
}

export function setPrefs(patch: Partial<Prefs>) {
  ensureLoaded();
  current = { ...current, ...patch };
  apply(current);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* stockage indisponible (navigation privée) : la préférence vaut pour la session */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    subscribe,
    () => {
      ensureLoaded();
      return current;
    },
    () => DEFAULTS,
  );
}

const LIGHT_QUERY = "(prefers-color-scheme: light)";

function subscribeSystemTheme(listener: () => void) {
  const media = window.matchMedia(LIGHT_QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

/**
 * Thème réellement affiché, utile pour l'icône de la bascule.
 * Pendant l'hydratation, React utilise la valeur serveur (« dark ») puis corrige :
 * pas de décalage entre le HTML du serveur et le premier rendu client.
 */
export function useResolvedTheme(): "light" | "dark" {
  const { theme } = usePrefs();
  const systemLight = useSyncExternalStore(
    subscribeSystemTheme,
    () => window.matchMedia(LIGHT_QUERY).matches,
    () => false,
  );
  if (theme !== "system") return theme;
  return systemLight ? "light" : "dark";
}
