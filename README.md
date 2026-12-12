# ArchiMeuble — Frontend

Site de [ArchiMeuble](https://www.archimeuble.com), menuisier à Lille : vitrine, configurateur 3D de meubles sur mesure,
réalité augmentée (« Voir chez moi »), boutique, échantillons, demandes de devis, paiement et espace d'administration.

Ce dépôt ne contient que le **frontend** (Next.js). Les données, les prix, les paiements et la génération des
fichiers 3D et de fabrication sont dans le dépôt **backend** (`back/` : PHP, PostgreSQL et générateur Python), qui
tourne sous Docker.

## Sommaire

- [Stack](#stack)
- [Installation en local](#installation-en-local)
- [Scripts](#scripts)
- [Pages](#pages)
- [Configurateur](#configurateur)
- [Format des prompts](#format-des-prompts)
- [Visualisation 3D et fichiers générés](#visualisation-3d-et-fichiers-générés)
- [Communication avec le backend](#communication-avec-le-backend)
- [Administration](#administration)
- [Référencement](#référencement)
- [Organisation du code](#organisation-du-code)
- [Branches et déploiement](#branches-et-déploiement)
- [Tests](#tests)
- [Dépannage](#dépannage)

## Stack

| | |
|---|---|
| Framework | Next.js 16 (Pages Router, Turbopack), React 19, TypeScript |
| Styles | Tailwind CSS 4 — couleurs et typographie (Geist, Geist Mono) dans `styles/globals.css` |
| 3D | Three.js, React Three Fiber et Drei pour le configurateur ; `<model-viewer>` sur certaines pages |
| Paiement | Stripe |
| Tests | Vitest |
| Hébergement | Vercel (région Paris, `cdg1`) |

## Installation en local

Prérequis : **Node.js 20.9 ou plus récent** et **Docker** (pour le backend).

### Les deux dépôts côte à côte

Le frontend et le backend sont dans des dépôts séparés, qui doivent être dans le même dossier : le backend monte
`../front/public/models` pour y écrire les fichiers 3D qu'il génère.

```
archimeuble/
├── back/    (backend PHP)
└── front/   (ce dépôt)
```

### 1. Lancer le backend

```bash
cd back
docker compose up -d
```

Il démarre trois conteneurs :

| Conteneur | Adresse | Rôle |
|---|---|---|
| `archimeuble-backend` | http://localhost:8000 | API PHP et générateur 3D Python |
| `archimeuble-postgres` | port 5432 | Base de données PostgreSQL |
| `archimeuble-adminer` | http://localhost:8080 | Interface web de la base |

Le code du backend est monté dans le conteneur : ses dépendances PHP (`back/vendor/`) doivent être installées.
En cas de doute, ou si l'API répond par une erreur PHP, lancez :

```bash
docker exec archimeuble-backend composer install
```

### 2. Lancer le frontend

```bash
cd front
npm install
cp .env.example .env.local   # puis compléter les valeurs (voir ci-dessous)
npm run dev
```

Le site est sur http://localhost:3000.

### Variables d'environnement

À mettre dans `.env.local`, qui n'est jamais commité. Sur Vercel, elles se règlent dans les paramètres du projet.

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_API_URL` | Adresse du backend PHP (`http://localhost:8000` en local) |
| `BACKEND_URL` | Adresse du backend pour le serveur Next seulement, si `NEXT_PUBLIC_API_URL` est vide |
| `ADMIN_PATH` | Chemin de l'administration (voir [Administration](#administration)) — **indispensable pour y accéder**. Ancien nom : `NEXT_PUBLIC_ADMIN_PATH`, encore lu côté serveur mais recopié dans le code des navigateurs : à renommer |
| `FRONT_PROXY_SECRET` | Secret partagé avec le backend (même valeur des deux côtés, 32 caractères au moins) : transmet l'adresse des visiteurs pour les limites anti-abus du backend |
| `NEXT_PUBLIC_SITE_URL` | Adresse canonique du site pour le référencement (par défaut `https://www.archimeuble.com`) |

Les variables `NEXT_PUBLIC_*` sont copiées dans le code envoyé aux navigateurs : n'y mettez jamais de secret.
Les autres réglages (clé secrète Stripe, e-mails Resend, Calendly, Crisp…) sont dans `back/.env`.

## Scripts

| Commande | |
|---|---|
| `npm run dev` | Serveur de développement (port 3000) |
| `npm run build` puis `npm run start` | Version de production en local (port 3000) |
| `npm test` | Tests (Vitest) |
| `npm run test:watch` | Tests relancés à chaque modification |
| `npm run lint` | ESLint |

## Pages

| Adresse | Page |
|---|---|
| `/` | Accueil |
| `/models` | Modèles de meubles, par catégorie ; chaque modèle ouvre le configurateur |
| `/configurator/[id]` | Configurateur 3D d'un modèle (voir [Configurateur](#configurateur)) |
| `/ar` | Ouverture en réalité augmentée sur téléphone, depuis le QR code du configurateur |
| `/realisations` | Réalisations de l'atelier, gérées dans l'administration |
| `/catalogue`, `/catalogue/[id]` | Boutique (quincaillerie, accessoires) |
| `/samples` | Commande d'échantillons de matériaux |
| `/demande-devis` | Demande de devis (avec pièces jointes) |
| `/contact-request` | Formulaire de contact |
| `/avis` | Avis clients et formulaire pour en laisser un |
| `/cart`, `/checkout` | Panier et commande |
| `/paiement/[token]` | Lien de paiement envoyé par l'atelier : redirige vers la page de paiement Stripe Checkout |
| `/paiement/confirmation` | Retour de Stripe après paiement (commandes du panier et liens de paiement) |
| `/order-confirmation/[orderId]` | Confirmation de commande |
| `/mentions-legales`, `/confidentialite` | Pages légales |
| `/sitemap.xml` | Plan du site pour Google (voir [Référencement](#référencement)) |

`/facades` (configurateur de façades seules) existe mais n'est liée depuis aucune page.

## Configurateur

`src/pages/configurator/[id].tsx`, en 5 étapes : **Dimensions**, **Division**, **Portes**, **Matières**, **Finitions**
(définies dans `src/components/configurator/steps/steps.ts`).

### Le meuble : un arbre de zones

Le meuble est un arbre de **zones** (`src/components/configurator/ZoneEditor/types.ts`) :

- une zone `leaf` est un compartiment : vide, tiroir, penderie, porte…
- une zone `vertical` est divisée en colonnes, une zone `horizontal` en étagères ;
- les proportions des parties sont dans `splitRatio` (2 parties) ou `splitRatios` (3 et plus), en pourcentages ;
- une porte peut couvrir un compartiment (`content`) ou tout un groupe de zones (`doorContent`).

Les opérations sur cet arbre (diviser, redimensionner, poser une façade, sélectionner, supprimer) sont dans
`src/lib/configurator/`, chacune avec ses tests. Les modifications de l'arbre de zones passent par `useHistory`
(`src/hooks/useHistory.ts`) : annuler / rétablir avec les boutons ou Ctrl+Z / Ctrl+Y. Les dimensions du meuble
n'y sont pas.

### Limites de fabrication

`src/lib/configurator/constraints.ts` regroupe toutes les limites physiques (en mm), réglables à un seul endroit :

| Limite | Valeur |
|---|---|
| Largeur du meuble | 30 cm à 2,8 m (longueur d'une plaque) |
| Hauteur (pieds compris) | 30 cm à 2,2 m |
| Profondeur | 20 à 80 cm |
| Colonne / casier | au moins 20 cm de large / 10 cm de haut |
| Étagère | 1 m de portée au plus |
| Porte (un vantail) | 15 à 60 cm |
| Tiroir | 20 cm à 1,2 m de large, 25 cm de profondeur au moins |
| Penderie | 80 cm de haut et 50 cm de profondeur au moins, 1,2 m de large au plus |

Les options impossibles sont désactivées avec leur raison. Un meuble hors limites (session ancienne, meuble réduit
après coup…) est signalé, et n'est ni généré ni enregistré tant qu'il n'est pas corrigé.

### Bouton « Corriger »

`src/lib/configurator/constraintFix.ts` rend un meuble hors limites fabricable en gardant ce qui a été dessiné :

| Problème | Correction |
|---|---|
| Trop large pour des tiroirs, une double porte, des étagères ou une penderie | Partagé en colonnes identiques (une pile de tiroirs de 1,38 m devient deux piles de 69 cm) |
| Porte simple de plus de 60 cm | Double porte |
| Porte vitrée ou push trop large | Deux portes, ouvrant l'une à gauche, l'autre à droite |
| Double porte trop étroite | Porte simple |
| Compartiments trop petits | Remis à égalité, ou moins nombreux si cela ne suffit pas |
| Dimension hors limites | Ramenée à la limite |
| Impossible à sauver (tiroir trop étroit ou trop peu profond, penderie trop basse…) | Retiré, et signalé |

La correction s'annule comme toute modification. Ce qui ne peut pas être corrigé seul ouvre l'étape concernée.

### Prix

Le prix est **estimé par le backend** (`/backend/api/pricing/estimate.php`) à chaque modification et affiché en
fourchette (prix ± écart type, détail par poste). Le frontend ne calcule rien (`src/lib/pricing.ts` ne fait
qu'afficher) : le backend recalcule le prix à l'enregistrement. Les tarifs se règlent dans l'administration
(« Gestion des prix »).

### Partage et enregistrement

- **Partager** crée un lien `/configurator/[id]?partage=<code>` qui rouvre le meuble tel qu'il était.
- **Valider** enregistre la configuration du client (elle apparaît dans « Configurations clients » de l'admin).

### Réalité augmentée (« Voir chez moi »)

Le meuble est exporté depuis la scène 3D du configurateur (portes fermées, couleurs et textures comprises), pas depuis
le modèle du générateur Python (`src/lib/ar/`).

- **iPhone / iPad** : AR Quick Look, avec un fichier USDZ créé dans le navigateur.
- **Android** : Scene Viewer, avec un fichier GLB déposé sur le backend. Il ne fonctionne qu'en **https**, donc pas
  depuis `localhost`.
- **Ordinateur** : un QR code ouvre la page `/ar` sur le téléphone.

## Format des prompts

Un meuble est décrit par un **prompt**, une chaîne de caractères que lit le générateur Python
(`back/python/procedure_real.py`) pour produire le GLB et le DXF.

- **Écriture** : `src/lib/configurator/promptWriter.ts` (`buildFurniturePromptText`, `buildZonePrompt`), à partir de
  l'arbre de zones et des options du configurateur. C'est le seul endroit qui écrit un prompt : le même texte sert
  au générateur, à la configuration enregistrée, au lien de partage et au modèle du catalogue.
- **Relecture** : `src/lib/configurator/promptZones.ts` (`parsePromptRootZone`, `parsePromptWholeDoor`), appelé par
  `parsePromptToConfig` dans `src/pages/configurator/[id].tsx`. Les deux fichiers vont ensemble : un code ajouté
  d'un côté doit l'être de l'autre (et dans `procedure_real.py`).
- **Contrôle** : `checkModelPrompt` (même fichier) vérifie un prompt saisi à la main pour un modèle du catalogue
  (écriture, puis limites de fabrication).

Le prompt ne porte que la géométrie. Les couleurs, les modèles de poignées et de caissons de tiroirs, l'éclairage,
les panneaux retirés, le montage (applique ou encastré)… sont dans `config_data`, enregistré à côté.

### Structure

```
M1(largeur,profondeur,hauteur) [Zg(l,p)][Zd(l,p)] [W] EbF [S | S2(h)] [P2 | Pg | Pd] <découpage>
```

Les options sont écrites dans cet ordre, celui qu'attend le générateur. Le prompt enregistré garde le type du modèle
de départ (`M1` à `M5`), mais celui envoyé au générateur commence toujours par `M1` : le générateur lit `M2` et `M3`
comme des meubles à 4 cotes (sous mansarde, sous escalier), que le configurateur ne sait pas faire.

### Options du meuble

| Code | Signification |
|---|---|
| `M1(1500,500,730)` | Création du meuble : largeur, profondeur, hauteur en mm (100 à 6000 mm, contrôlé par le backend) |
| `Zg(l,p)`, `Zd(l,p)` | Bord avant arrondi plein, sur toute la hauteur, à gauche ou à droite : `l` = largeur (comprise dans la largeur totale du meuble), `p` = profondeur de la courbe, en mm (60 et 60 par défaut) ; `Z` seul (anciens textes) : les deux côtés |
| `W` | Plateau posé sur le dessus ; le caisson se construit dessous |
| `E` | Côtés et dessus du meuble, toujours écrits |
| `b` | Planche du bas |
| `F` | Planche de fond |
| `S` | Socle à pieds métal |
| `S2(h)` | Socle caisson bois de `h` mm (80, 100, 120 ou 150) ; `S2` sans hauteur (anciens textes) : 100 mm dans le configurateur |
| `P2`, `Pg`, `Pd` | Porte du meuble entier (double, ouvrant à gauche, à droite), écrite seulement si aucune porte n'est posée dans le découpage |

Rien après `EbF` : pas de socle, pas de porte du meuble entier.

### Découpage

| Code | Signification |
|---|---|
| `V3(…)`, `H3(…)` | 3 colonnes (`V`) ou 3 niveaux (`H`) de taille égale |
| `V[300,700](…)` | Colonnes en **poids relatifs** : le générateur divise chaque poids par leur somme. Le configurateur écrit les pourcentages ×10 (précision de 0,1 %) ; les poids doivent être des entiers supérieurs à 0 |
| `HI…`, `VI…` | Division sans planches : piles de tiroirs, ou division dont le client a retiré toutes les planches |
| `H[…](HI[…](T,T),…)` | Tiroirs voisins dans une division à planches : ils sont regroupés en bloc sans planche entre eux |
| `Pg(…)`, `P2(H2(,))`… | Porte posée sur tout un groupe de zones |

Dans une division, les parties sont séparées par des virgules ; une partie vide est un compartiment vide. Les niveaux
(`H`) sont écrits **du bas vers le haut**, les colonnes (`V`) de gauche à droite.

### Contenu d'une case

Une case s'écrit dans cet ordre : sa porte, son contenu, puis `n`, `c` et `D` (par exemple `PgT`, une porte devant un
tiroir, ou `PcD`, une porte coulissante devant une penderie).

| Code | Signification |
|---|---|
| `Pg`, `Pd`, `P2` | Porte ouvrant à gauche, à droite, double porte |
| `Pc` | Porte coulissante (2 ou 3 vantaux selon la largeur, choisis par le générateur) |
| `Pm`, `Po` | Porte vitrée, porte push (le prompt ne porte pas leur sens d'ouverture) |
| `T`, `To` | Tiroir, tiroir push |
| `D` | Penderie (seule, ou tringle derrière une porte) |
| `n`, `n(-20)` | Niche : affleurante, ou décalée en mm (négatif : encastrée, positif : débordante) |
| `c` | Passe-câble |
| Chiffre après une porte ou `T` | Poignée : `0` aucune, `1` barre verticale, `2` barre horizontale, `3` bouton, `4` encastrée |

Le chiffre de poignée n'est écrit que si la façade a son propre réglage ; sinon, c'est celui du meuble
(`config_data.handles`) qui s'applique. `To` et `Po` n'ont pas de poignée. Le générateur lit le chiffre mais ne
dessine pas les poignées. À la relecture, `P2` suivi d'un chiffre (`P21`) est une double porte avec poignée, jamais
une porte `P` à poignée horizontale.

Codes encore relus pour les anciens textes, que le configurateur n'écrit plus : `G(…)` (groupe sans porte), `P` seul
(porte à gauche). `p` (panneau perforé) et `v` (étagère en verre) sont ignorés à la relecture ; le mode longueur
(`VL`, `HL`) est refusé par `checkModelPrompt`.

### Lire un prompt

1. Lire les cotes de `M1(…)` : largeur, profondeur, hauteur en mm.
2. Lire les options jusqu'au premier `V`, `H` ou à la première porte de groupe : bords arrondis, plateau, socle,
   porte du meuble entier. Une porte suivie d'une parenthèse (`Pg(V2(,))`) est une porte de groupe, posée sur le
   découpage ; sans parenthèse (`EbFPdV2(,)`), c'est la porte du meuble entier.
3. Découper le reste en arbre : chaque `V`/`H` ouvre une division, ses enfants sont séparés par les virgules de
   premier niveau (les virgules entre crochets ou dans une sous-division n'en séparent pas).
4. Pour chaque division, calculer la part de chaque enfant : poids ÷ somme des poids (parts égales sans crochets).
   Ces parts s'appliquent à l'espace intérieur, une fois retirés les panneaux et le socle : les tailles obtenues sont
   donc approximatives.
5. Remettre les niveaux `H` dans l'ordre visuel : le **premier enfant est en bas**.
6. Lire chaque case : porte, contenu, puis `n`, `c`, `D` et le chiffre de poignée.

### Exemple simple

`M1(1000,400,2000)EbFS2(100)V[330,330,340](,T,H2(,PgD))` : meuble de 1 m × 40 cm × 2 m sur caisson bois de 100 mm,
en trois colonnes : la première vide, la deuxième avec un tiroir, la troisième en deux niveaux, avec en haut une
penderie derrière une porte ouvrant à gauche.

### Exemple complet : armoire

```
M1(2000,600,2200)Zd(60,60)EbFS2(100)V[300,400,300](H[300,700](HI[150,150](T,T),PgD),P21(H4(,,,)),H[300,200,500](n(-20)c,HI[100,100](To,To),Pd(H2(,))))
```

Décomposition :

```
M1(2000,600,2200)      armoire de 2 m de large, 60 cm de profondeur, 2,20 m de haut
Zd(60,60)              bord avant arrondi à droite, 60 mm de large (compris dans les 2 m)
E b F                  côtés et dessus, planche du bas, fond
S2(100)                socle caisson bois de 100 mm
V[300,400,300]         3 colonnes : 30 % / 40 % / 30 % (≈ 60 / 80 / 60 cm)
├─ colonne gauche : H[300,700]               2 niveaux, de bas en haut
│  ├─ bas, 30 %  : HI[150,150](T,T)          2 tiroirs empilés sans planche entre eux, 15 % chacun
│  └─ haut, 70 % : PgD                       penderie derrière une porte ouvrant à gauche
├─ colonne centrale : P21(H4(,,,))           double porte (poignées en barre verticale) devant
│                                            4 niveaux égaux vides, donc 3 étagères
└─ colonne droite : H[300,200,500]           3 niveaux, de bas en haut
   ├─ bas, 30 %    : n(-20)c                 niche ouverte, en retrait de 20 mm, avec passe-câble
   ├─ milieu, 20 % : HI[100,100](To,To)      2 tiroirs push empilés, 10 % chacun
   └─ haut, 50 %   : Pd(H2(,))               porte ouvrant à droite devant 2 niveaux vides (1 étagère)
```

Ce qui se voit de face : à gauche, une porte haute au-dessus de deux tiroirs ; au centre, une grande double porte
sur toute la hauteur ; à droite, une niche ouverte en bas, deux tiroirs sans poignée, puis une porte. Le chiffre `1`
de `P21` ne s'écrit que parce que ces portes ont leur propre sens de poignée ; les autres façades suivent le réglage
du meuble (`config_data.handles`), qui n'est pas dans le prompt.

### Exemple complet : buffet bas

```
M1(1600,450,800)Zg(60,60)Zd(60,60)WEbFSV3(Po,HI2(T2,T2),Po)
```

```
M1(1600,450,800)       buffet de 1,60 m × 45 cm × 80 cm
Zg(60,60)Zd(60,60)     bords avant arrondis des deux côtés
W                      plateau posé sur le dessus
E b F                  côtés et dessus, planche du bas, fond
S                      pieds métal
V3(…)                  3 colonnes égales (≈ 50 cm chacune)
├─ Po                  porte push (sans poignée), compartiment vide derrière
├─ HI2(T2,T2)          2 tiroirs de même hauteur sans planche entre eux, poignées en barre horizontale
└─ Po                  porte push
```

Ces deux exemples ont été vérifiés : `checkModelPrompt` les accepte, et le configurateur, après les avoir relus,
réécrit exactement le même texte.

## Visualisation 3D et fichiers générés

- **Configurateur** : la 3D est calculée dans le navigateur avec React Three Fiber (`src/components/configurator/`),
  à partir de l'arbre de zones. Elle se met à jour instantanément, sans passer par le backend.
- **Génération** : au moment d'enregistrer (« Valider »), le prompt est envoyé au générateur du backend
  (`apiClient.generate` → `/api/generate` → `GenerateRoutes.php`), qui produit le fichier 3D **GLB** et le fichier
  de découpe **DXF** pour l'atelier. Si la génération échoue, la configuration est enregistrée quand même, sans ces
  fichiers. Les GLB sont écrits dans `public/models/` (dossier monté par Docker) et servis à l'adresse `/models/…`.
- **`<model-viewer>`** n'est chargé que sur les pages qui le déclarent (`needsModelViewer`, voir `src/pages/_app.tsx`),
  comme le panier.

## Communication avec le backend

Trois façons d'appeler le backend, selon l'endroit :

1. **Depuis le navigateur**, avec `src/lib/apiClient.ts`, qui centralise les appels :

   ```typescript
   import { apiClient } from '@/lib/apiClient';

   const models = await apiClient.models.getAll();            // modèles de meubles
   const model = await apiClient.models.getById(3);
   const categories = await apiClient.categories.getAll(true); // catégories actives
   const result = await apiClient.generate.generate(prompt);   // GLB et DXF
   ```

   Groupes disponibles : `adminAuth`, `categories`, `models`, `configurations`, `generate`, `samples`, `arModels`.
   En cas d'erreur (backend en panne, réponse sans données), les fonctions lèvent une erreur : à intercepter.

2. **Par les routes API de Next** (`src/pages/api/`) : elles relaient les requêtes vers le backend en gardant les
   cookies de session. `/backend/api/*` est réécrit vers `/api/proxy/*` (voir `next.config.js`), qui relaie tout
   fichier PHP du backend, envois de fichiers compris.

3. **Depuis le serveur Next** (pages rendues côté serveur, plan du site), avec `src/lib/backendServer.ts`.

Les images envoyées (`/uploads/…`), les modèles 3D (`/models/…`) et les textures (`/textures/…`) sont aussi relayés
vers le backend (`next.config.js`).

## Administration

### Accès

L'administration n'est pas à `/admin` : cette adresse renvoie volontairement une 404. Elle est servie sous le chemin
défini par `ADMIN_PATH` (par exemple `http://localhost:3000/mon-chemin/login`), réécrit vers les pages
`src/pages/admin/` par `src/proxy.ts`. **Sans cette variable, l'administration est inaccessible.**

Les comptes administrateurs et la session sont gérés par le backend (PostgreSQL), avec un cookie de session.

### Sections

| Section | Contenu |
|---|---|
| Modèles de meubles | Créer, modifier, supprimer les modèles et leurs catégories |
| Catalogue & Pièces | Articles de la boutique et leurs variantes |
| Façades | Façades vendues seules |
| Configurations clients | Meubles enregistrés par les clients ; création d'une commande depuis une configuration |
| Gestion des commandes, Paiements | Commandes, liens de paiement Stripe, transactions |
| Demandes clients | Demandes de devis et de contact |
| Demandes de RDV, Calendrier | Rendez-vous (Calendly) |
| Gestion des prix | Tarifs utilisés par l'estimation du configurateur |
| Échantillons | Échantillons proposés et statistiques |
| Avis clients | Modération des avis |
| Réalisations | Projets de la page Réalisations, avec leurs photos |
| Paramètres | Mot de passe, modèles d'e-mails |

### Créer ou modifier un modèle

Un modèle se dessine **dans le configurateur**, ouvert depuis « Modèles de meubles » en mode administration
(`?adminMode=createModel` ou `?adminMode=editModel`). On y règle le meuble comme un client, puis on l'enregistre comme
modèle avec son nom, sa description, sa catégorie et ses images. Son prompt est enregistré avec lui.

## Référencement

- Chaque page publique déclare son titre, sa description et son aperçu de partage avec le composant
  `src/components/Seo.tsx`. Les données lues par Google (entreprise, FAQ, produits, fil d'Ariane) sont dans
  `src/lib/seo.ts`, à tenir à jour avec le pied de page et les mentions légales.
- `/sitemap.xml` est généré à la demande à partir des modèles et des articles du backend ; `public/robots.txt`
  le déclare et écarte le panier et le paiement.
- Les pages du configurateur, des articles et des réalisations sont rendues par le serveur : Google et les aperçus
  de liens (WhatsApp, Facebook…) reçoivent la page complète. Si le backend ne répond pas en 4 secondes, elles se
  chargent dans le navigateur. Un modèle ou un article supprimé renvoie une vraie 404.

## Organisation du code

```
front/
├── public/              images, textures, robots.txt ; models/ reçoit les GLB du backend
├── styles/globals.css   couleurs, typographie et styles globaux
├── next.config.js       relais vers le backend, en-têtes de sécurité, images autorisées
├── vercel.json          déploiement
└── src/
    ├── pages/           une page par fichier ; pages/api : routes qui relaient le backend
    ├── components/      un dossier par partie du site : home, models, configurator, catalogue, samples,
    │                    realisations, avis, devis, checkout, ar, admin, shared, ui (composants de base)
    ├── hooks/           useHistory (annuler / rétablir), useCartCount (compteur du panier)…
    ├── lib/
    │   ├── apiClient.ts       appels au backend depuis le navigateur
    │   ├── backendServer.ts   appels au backend depuis le serveur Next
    │   ├── configurator/      arbre de zones, façades, limites de fabrication, correction automatique
    │   ├── ar/                export du meuble et ouverture de la réalité augmentée
    │   ├── cartCount.ts       compteur du panier (échantillons, boutique, façades)
    │   ├── pricing.ts         affichage de l'estimation de prix
    │   └── seo.ts             référencement
    └── proxy.ts         accès à l'administration par son chemin secret
```

## Branches et déploiement

- `dev` : branche principale du développement ; les fonctionnalités y arrivent par pull request.
- `main` : production (https://www.archimeuble.com), mise à jour depuis `dev` par pull request.
- Vercel déploie automatiquement `main` et `dev` (`vercel.json`).

## Tests

```bash
npm test                 # tous les tests (fichiers *.test.ts à côté du code testé)
npm run test:watch       # en continu pendant le développement
```

Vérifier que le frontend joint le backend :

```bash
# Le backend répond directement
curl http://localhost:8000/backend/api/models.php

# Le frontend relaie bien vers le backend
curl http://localhost:3000/api/models

# Un modèle 3D généré est accessible
curl -I http://localhost:3000/models/<fichier>.glb
```

## Dépannage

| Symptôme | Cause et remède |
|---|---|
| « Le backend a retourné une réponse inattendue », pas de modèles | Le backend répond par une erreur PHP, souvent des dépendances manquantes : `docker exec archimeuble-backend composer install` |
| « Erreur de connexion au backend » | Le backend n'est pas lancé : `docker compose up -d` dans `back/`, puis vérifier `NEXT_PUBLIC_API_URL` |
| Erreurs CORS dans la console | Le navigateur appelle le backend directement : vérifier `FRONTEND_URL` dans `back/docker-compose.yml` (`http://localhost:3000` en local) |
| Le modèle 3D généré ne s'affiche pas | Vérifier que le GLB existe dans `public/models/` (les deux dépôts doivent être côte à côte) et que l'adresse renvoyée par l'API est `/models/<fichier>.glb` ; voir la console du navigateur |
| `/admin` affiche une 404 | Normal : utiliser le chemin défini par `ADMIN_PATH` |
| Administration déconnectée en boucle | Le cookie de session du backend n'arrive pas : vérifier les cookies du domaine `localhost` et que le backend tourne |
| Erreur d'hydratation après beaucoup de modifications | Le serveur de développement sert une version périmée : recharger la page, sinon relancer `npm run dev` |
| La réalité augmentée ne s'ouvre pas sur Android en local | Scene Viewer exige le https : tester sur le site en ligne |
| Base locale sans catégories ni articles | Normal : elle ne contient pas les données de production ; les créer dans l'administration |


# Pipeline Complète
 CONFIGURATEUR (front/src/pages/configurator/[id].tsx)
 │  état : width/height/depth, socle, rootZone (arbre de zones), doorType/doorSide, doorsOpen,
 │         mountingStyle, installation, finish, couleurs (unique / multi / par zone),
 │         handleDefaults, deletedPanelIds
 │
 ├─ VUE 3D : calculée dans le navigateur depuis rootZone, sans appel au backend
 │
 ├─(A) À L'ENREGISTREMENT (« Valider », étape D) → generateManufacturingFiles()
 │      prompt = buildFurniturePromptText({ forGenerator: true })   (lib/configurator/promptWriter.ts)
 │             = M1(w,d,h) [Zg/Zd] [W] EbF [S|S2(h)] [P2|Pg|Pd] + découpage (buildZonePrompt)
 │      POST /api/generate {prompt, closed, color|colors, deletedPanels?, zones?}
 │        └ GenerateRoutes.php : regex du prompt, bornes 100–6000 mm, throttle 60 / 10 min par IP
 │            └ python/procedure_real.py <prompt> <out.glb> [--closed] [--colors] [--deleted-panels] [--zones]
 │                 process() (parse M/E/F/V/H/P/T/S/D/c…) → planches → textures/couleurs
 │                 → scene.export(.glb)  +  DXF (contours, alésages par diamètre)  + python/pieces/piece_general.dxf
 │        ← {glb_url, dxf_url}  → transmis à save.php (échec : enregistrement sans GLB ni DXF)
 │
 ├─(B) PRIX : currentPriceOrReason() → POST /api/pricing/estimate (FurniturePriceCalculator)
 │
 ├─(C) PARTAGE : buildConfigPayload() → configurations/share.php (code court) → request.php (e-mail devis)
 │
 └─(D) « VALIDER » : buildConfigPayload() → { fullPrompt, configData }
        prompt enregistré = buildFurniturePromptText({ forGenerator: false })
                          = même texte que (A), en gardant le type du modèle de départ (M1 à M5)
        + generateManufacturingFiles() (A) → glb_url, dxf_url
        POST /backend/api/configurations/save.php  {prompt, config_data, glb_url, dxf_url, price, status}
          └ ConfigurationSaveService : recalcule le prix depuis config_data (ignore le prix du front),
            valide glb/dxf_url (/models/*.glb|dxf), INSERT configurations (status en_attente_validation),
            mail de notification admin
                │
 ADMIN          ▼
   admin/update-configuration-status → 'validee'
   admin/configurations/price (prix ajusté + note → price_adjusted=true)
   files/dxf?id=… → configurations.dxf_url, sinon fallback python/pieces/piece_general.dxf
                │
 PANIER         ▼
   cart/index.php POST → CartRepository.addItem : refuse si status ≠ 'validee'
   (+ échantillons, catalogue, façades ; CartShipping pour la livraison)
                │
 COMMANDE       ▼
   orders/create.php → OrderCreationService.createFromCart (transaction)
     contrôles : panier non vide, configs appartenant au client, toutes 'validee'
     total = Σ configuration.price × qté + lignes annexes + livraison
     INSERT orders (pending) + order_items(prompt, config_data, glb_url, qté, prix)
     UPDATE configurations.status = 'en_commande' ; vidage du panier
                │
 PAIEMENT       ▼
   Stripe PaymentIntent (complet / acompte / solde / lien de paiement)
   webhook → PaymentConfirmationService.confirm : le montant reçu doit égaler total_amount
     → orders.status='confirmed', payment_status, mails client + admin, facture PDF (legacy/InvoiceService)