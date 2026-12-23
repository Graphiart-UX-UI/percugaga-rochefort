# App PercuGaGa Rochefort-du-Gard — vidéos de travail djembé & dunun

## Contenu du dossier
| Fichier | Rôle |
|---|---|
| `index.html`, `app.js`, `style.css` | L'application |
| `data.js` | **Le catalogue** (rythmes, parties, liens vidéo, réglages) |
| `admin.html` | Éditeur du catalogue → génère un nouveau `data.js` |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installation sur téléphone (icône d'écran d'accueil) |

**Logo** : `icons/logo.png` a été extrait d'une capture du site. Pour un rendu net, remplacez-le par le fichier source du logo (PNG carré 512 px minimum, fond transparent), puis régénérez `icon-192.png` et `icon-512.png`.

## Mettre en ligne (gratuit)
L'app est un site statique : aucun serveur ni base de données.
- **Netlify Drop** (le plus simple) : glisser le dossier sur app.netlify.com/drop.
- **GitHub Pages** ou un autre hébergement.
Ensuite, le menu « Accès aux adhérents » du site WordPress peut pointer directement vers l'adresse de l'app.
Le HTTPS est indispensable (code d'accès et installation sur mobile).

## Ajouter des vidéos
1. Publier la vidéo sur YouTube en **« Non répertoriée »** (visible uniquement avec le lien).
2. Ouvrir `admin.html`, saisir le code, coller le lien dans la partie concernée.
3. Cliquer **Télécharger data.js** et remplacer le fichier en ligne.
4. Après une modification de `app.js` ou `style.css`, changer `VERSION` dans `sw.js`.

Alternative : déposer des `.mp4` dans un dossier `videos/` et renseigner le champ « fichier ».

## Code d'accès
La liste des vidéos est **chiffrée** dans `data.js` (AES-256, clé dérivée du code d'accès). Sans le code, les liens sont illisibles.
- Pour modifier le catalogue : ouvrir `admin.html`, saisir le code actuel, modifier, télécharger `data.js` et le remplacer sur GitHub.
- Pour changer le code (conseillé à chaque saison) : `admin.html` > Réglages > Nouveau code. Les adhérents devront saisir le nouveau code.
- Le code n'est écrit nulle part dans le dépôt : ne le perdez pas.
- Pour que les vidéos soient introuvables hors de l'app, réglez-les en « Non répertoriée » sur YouTube.

## Fonctions pour les adhérents
- Recherche, filtres par instrument (djembé, dunun, sangban, kenkeni, ensemble) et niveau
- Lecture ralentie (×0,5 / ×0,75), retour 5 s, **boucle A-B** sur un passage
- Favoris, case « Je maîtrise » et barre de progression (mémorisés sur le téléphone)
- Phrasé / notation affiché sous la vidéo

## Infos affichées
Le lieu (La Rouvette), les horaires et les contacts de Rochefort-du-Gard sont en haut de `data.js` (`lieux`, `contacts`). Les horaires sont à compléter.
