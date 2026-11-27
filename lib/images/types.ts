/** Types partagés entre les route handlers « images » et l'interface (aucun import serveur). */

export type ImageSource =
  | "img"
  | "srcset"
  | "lazy"
  | "picture"
  | "meta"
  | "icon"
  | "css"
  | "link"
  | "attr"
  | "text"
  | "direct";

export interface FoundImage {
  url: string;
  /** Texte alternatif ou titre, quand la page en fournit un. */
  alt: string | null;
  /** D'où vient l'image dans la page (balise img, arrière-plan CSS, balise meta…). */
  source: ImageSource;
}

export interface ScanResult {
  /** URL finale analysée (après redirections). */
  pageUrl: string;
  /** "page" : une page web ; "image" : le lien pointait directement vers une image. */
  kind: "page" | "image";
  title: string | null;
  images: FoundImage[];
  /** Vrai si la page contenait plus d'images que le plafond. */
  truncated: boolean;
}
