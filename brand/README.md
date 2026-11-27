# Logo YouDownloader

## L'idée

**La pastille ouverte.** Un disque, la forme signature du style Glass, est fendu à l'horizontale, et sa moitié basse a glissé vers le bas. L'écart dessine un chevron : le contenu tombe chez vous. Le symbole ne représente ni une vidéo ni une image, il couvre donc les deux onglets de l'application.

## Fichiers

| Fichier | Usage |
|---|---|
| `logo/youdownloader-symbol.svg` | Symbole seul, fichier maître (à partir de 32 px) |
| `logo/youdownloader-symbol-small.svg` | Symbole pour les petites tailles, fente élargie (16 à 32 px : favicon) |
| `logo/youdownloader-symbol-white.svg` | Symbole blanc, sur fond sombre |
| `logo/youdownloader-app-tile.svg` | Icône d'app : tuile arrondie noire, symbole blanc |
| `logo/youdownloader-horizontal.svg` (+ `-white`) | Symbole et nom côte à côte : en-têtes, documents |
| `logo/youdownloader-stacked.svg` (+ `-white`) | Symbole au-dessus du nom : écrans de démarrage, formats carrés |
| `logo/youdownloader-wordmark.svg` (+ `-white`) | Nom seul |
| `png/` | Exports PNG transparents des versions ci-dessus |

Les fichiers SVG sont les fichiers maîtres. Le nom y est converti en tracés : aucune police n'est nécessaire pour les afficher.

Dans l'application, les icônes sont dans `app/icon.svg` (favicon qui s'adapte au mode sombre), `app/favicon.ico`, `app/apple-icon.png` et `public/icons/` (PWA : 192, 512 et maskable). L'en-tête utilise le composant `components/ui/Logo.tsx`.

## Couleurs

Noir et blanc uniquement, comme l'interface.

| Nom | HEX | RGB |
|---|---|---|
| Encre | `#09090A` | 9, 9, 10 |
| Papier | `#F3F3F1` | 243, 243, 241 |

Le symbole est toujours d'une seule couleur : encre sur fond clair, papier sur fond sombre.

## Typographie

Le nom est composé en **Poppins** : « You » en Light (300), « Downloader » en SemiBold (600). C'est le même contraste que les titres de l'interface. Poppins est sous licence SIL Open Font License, voir `POPPINS-OFL.txt`. Cette licence autorise l'usage dans un logo.

## Règles

- **Zone de protection** : autour du logo, laisser un espace au moins égal à la hauteur de la fente (environ 1/7 du diamètre du symbole).
- **Tailles minimales** : symbole à 16 px (version `small` sous 32 px), combinaison horizontale à 120 px de large.
- **À ne pas faire** : déformer, faire pivoter, ajouter une ombre ou un dégradé, colorer les deux moitiés différemment, refermer ou élargir la fente à la main, mettre le symbole dans une autre forme que la tuile prévue.
- **Fond** : un fond uni clair ou sombre. Sur une photo, utiliser la tuile (`app-tile`).

## Point juridique

Aucune recherche d'antériorité n'a été faite. Si l'outil devient public, faites vérifier le symbole et le nom par un spécialiste des marques. Le nom « YouDownloader » commence par « You », ce qui peut évoquer YouTube.
