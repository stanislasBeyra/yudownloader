# YouDownloader

Outil personnel en deux onglets.

- **Vidéo** : enregistre des vidéos et de l'audio depuis YouTube, TikTok, Facebook, Instagram, X et des centaines d'autres sites. On colle un lien, on choisit la qualité (MP4 jusqu'à la 4K, MP3 ou M4A), et le fichier arrive dans le dossier Téléchargements du navigateur.
- **Image** : avec le lien d'une page web, l'outil affiche toutes les images de la page, on coche celles qu'on veut, puis on télécharge. Une image part telle quelle, plusieurs partent dans un ZIP. Avec le lien direct d'une image, on obtient cette image seule.

Tout tourne sur votre machine : une application Next.js dont les route handlers pilotent [yt-dlp](https://github.com/yt-dlp/yt-dlp) via [youtube-dl-exec](https://github.com/microlinkhq/youtube-dl-exec) pour la vidéo, et lisent les pages elles-mêmes pour les images. Aucun service tiers ne voit vos liens.

### Ce que l'onglet Image trouve, et ce qu'il ne trouve pas

Il trouve les balises `<img>` (dans leur plus grande variante `srcset`), les attributs de chargement différé (`data-src`…), `<picture>`, les images de partage (Open Graph, Twitter), les icônes, les arrière-plans CSS écrits dans la page et les liens vers des fichiers image. Il lit aussi les composants maison (`<pk-badge src="…">` et équivalents) et les URL d'images présentes dans les données JSON de la page. Les candidats incertains sont vérifiés auprès du site, et ceux qui renvoient une page web au lieu d'une image sont écartés.

Le serveur se présente honnêtement comme « YouDownloader ». Se faire passer pour Chrome est contre-productif : les protections anti-robots repèrent l'écart avec l'empreinte réelle du client et bloquent la requête.

Il ne trouve pas les images ajoutées par JavaScript après l'affichage (défilement infini, sites construits entièrement côté client), ni les images intégrées en `data:`. Les sites qui exigent une connexion, comme Instagram, Facebook ou Pinterest, ou qui bloquent les robots, comme Unsplash, ne livrent pas leurs images par cette méthode.

## Sur téléphone (PWA)

L'application s'installe comme une app : sur iPhone, avec Partager puis « Sur l'écran d'accueil » ; sur Android, avec le menu ⋮ puis « Installer l'application ». L'installation demande un site en HTTPS, ce que Dokploy fournit.

Sur Android, une fois l'app installée, on peut lui envoyer un lien depuis n'importe quelle app (YouTube, TikTok, navigateur) via « Partager », puis YouDownloader. Elle ouvre le bon onglet et lance l'analyse. L'iPhone ne permet pas ce partage vers une app web.

Le logo, ses variantes et ses règles d'usage sont dans [`brand/`](brand/README.md).

## Prérequis

- Node.js 20 ou plus récent
- Python 3.11 ou plus récent (`python3`), exigé par yt-dlp sur macOS et Linux
- ffmpeg dans le PATH, pour fusionner l'audio et la vidéo en HD et pour produire du MP3

Le binaire yt-dlp n'a pas besoin d'être installé à part : `npm install` le télécharge depuis la release officielle sur GitHub.

## Lancer

```bash
npm install
npm run dev      # développement, sur http://127.0.0.1:3000
# ou
npm run build && npm start
```

Le serveur n'écoute que sur `127.0.0.1` : il n'est pas joignable depuis le réseau.

## Quand un site ne marche plus

Les plateformes changent souvent leurs protections. Si les téléchargements échouent d'un coup, cliquez sur le bouton de mise à jour du moteur (icône circulaire en haut à droite). Il lance `yt-dlp -U`.

## Organisation

```
app/
  api/info/                  POST  lien → titre, miniature, formats proposés
  api/download/              POST  lance un téléchargement → { id }
  api/download/[id]/         DELETE annule et supprime les fichiers
  api/download/[id]/events/  GET   progression en direct (SSE)
  api/download/[id]/file/    GET   envoie le fichier au navigateur
  api/engine/                GET version · POST mise à jour de yt-dlp
  api/images/scan/           POST  lien → images de la page (ou l'image elle-même)
  api/images/proxy/          GET   aperçu d'une image (contourne l'anti-hotlink)
  api/images/file/           GET   une image, enregistrée directement
  api/images/zip/            POST  sélection → { id }
  api/images/zip/[id]/       GET   archive ZIP construite au fil de l'eau
lib/downloader/              vidéo : moteur, formats, tâches, validation, garde-fous
lib/images/                  images : extraction, analyse, récupération, ZIP
lib/net/safe-fetch.ts        requêtes sortantes protégées (IP vérifiée à la connexion)
components/home/             en-tête commun et onglets
components/downloader/       onglet Vidéo
components/images/           onglet Image : galerie et sélection
```

## Sécurité

- Seuls les liens `http(s)` vers des adresses publiques sont acceptés : pas de `file://`, pas de réseau local.
- Les routes refusent les requêtes venant d'un autre site (contrôle de `Host` et `Origin`, corps JSON obligatoire). Ça bloque les attaques CSRF et le DNS rebinding.
- yt-dlp est lancé sans shell, avec un tableau d'arguments, et le lien est placé après `--` : on ne peut pas lui injecter d'options.
- Les fichiers temporaires sont supprimés quand on passe à autre chose, et au plus tard après 30 minutes.
- Onglet Image : chaque requête sortante vérifie l'adresse IP réellement contactée, y compris après une redirection. Un domaine public qui pointe vers le réseau local est donc refusé.
- Le proxy d'images ne sert que des images, jamais de HTML, avec une CSP `sandbox` : un SVG piégé ne peut pas exécuter de script. Chaque image est plafonnée à 50 Mo, chaque archive à 1 000 images et 2 Go.

## Déploiement

Ce projet est pensé pour un usage local. Avant de le mettre sur un serveur :

- **Ajoutez une authentification.** Sans elle, n'importe qui peut se servir de votre bande passante et de votre IP.
- **Évitez Vercel** : les fonctions serverless n'ont pas Python, leur durée d'exécution est limitée, et les IP de datacenter sont souvent bloquées par YouTube.
- Sur un VPS, YouTube peut demander une connexion. yt-dlp accepte alors des cookies, de préférence ceux d'un compte secondaire.

Les réglages disponibles sont listés dans `.env.example`.

## Usage

Réservé à un usage personnel. Respectez les droits des auteurs et les conditions d'utilisation des plateformes.
# yudownloader
