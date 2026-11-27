/** Clé de stockage des préférences d'affichage, partagée avec lib/preferences.ts. */
export const PREFS_KEY = "yd-prefs";

/** Exécuté avant le premier affichage pour éviter un flash du mauvais thème. */
export const PREFS_BOOT_SCRIPT = `try{var p=JSON.parse(localStorage.getItem("${PREFS_KEY}")||"{}");if(p.theme==="light"||p.theme==="dark")document.documentElement.setAttribute("data-theme",p.theme);if(p.motion===false)document.documentElement.classList.add("motion-off")}catch(e){}`;
