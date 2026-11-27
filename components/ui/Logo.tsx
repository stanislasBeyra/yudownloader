/**
 * Symbole YouDownloader « Pastille ouverte » : un disque fendu dont la moitié basse a glissé ;
 * l'écart dessine un chevron : le contenu tombe chez vous.
 * Fichiers maîtres et règles d'usage : brand/.
 * `small` : version à fente élargie pour les tailles sous 32 px.
 */
export function LogoSymbol({ size = 32, small = false, className }: { size?: number; small?: boolean; className?: string }) {
  const [top, bottom] = small
    ? ["M40 105A88 88 0 0 1 216 105H166L128 143L90 105Z", "M40 151H90L128 189L166 151H216A88 88 0 0 1 40 151Z"]
    : ["M36 111A92 92 0 0 1 220 111H168L128 151L88 111Z", "M36 145H88L128 185L168 145H220A92 92 0 0 1 36 145Z"];

  return (
    <svg className={className} viewBox="0 0 256 256" width={size} height={size} aria-hidden="true" focusable="false" fill="currentColor">
      <path d={top} />
      <path d={bottom} />
    </svg>
  );
}
