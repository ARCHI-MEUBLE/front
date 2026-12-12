# ArchiMeuble — Frontend

Site de [ArchiMeuble](https://www.archimeuble.com), menuisier à Lille : vitrine, configurateur 3D de meubles sur mesure,
réalité augmentée (« Voir chez moi »), demandes de devis, paiement, boutique, échantillons et espace d'administration.

Le projet tient en **deux dépôts** de l'organisation GitHub `ARCHI-MEUBLE` :

| Dépôt | Contenu | Hébergement |
|---|---|---|
| `front` (ce dépôt) | Site et administration : Next.js, React, TypeScript | Vercel |
| `back` | API PHP, base PostgreSQL, générateur 3D Python (GLB et plans DXF), e-mails, paiements Stripe | Railway (Docker) |

Le frontend ne calcule rien d'important : prix, devis, commandes, paiements et fichiers de fabrication sont faits par
le backend. Le frontend affiche, dessine le meuble en 3D et relaie les appels.

## Sommaire

- [Reprendre le projet](#reprendre-le-projet)
- [Stack](#stack)
- [Installation en local](#installation-en-local)
- [Scripts](#scripts)
- [Pages](#pages)
- [Configurateur](#configurateur)
- [Du configurateur à la commande](#du-configurateur-à-la-commande)
- [Format des prompts](#format-des-prompts)
- [Visualisation 3D et fichiers générés](#visualisation-3d-et-fichiers-générés)
- [Communication avec le backend](#communication-avec-le-backend)
- [Administration](#administration)
- [Référencement](#référencement)
- [Organisation du code](#organisation-du-code)
- [Conventions](#conventions)
- [Branches et déploiement](#branches-et-déploiement)
- [Tests](#tests)
- [Dépannage](#dépannage)
- [Points ouverts](#points-ouverts)

## Reprendre le projet

### Dans quel ordre lire

1. **Ce fichier** : installation, configurateur, administration, déploiement du site.
2. **`back/README.md`** : API, base de données, règles de code du backend (strictes, vérifiées par la CI).
3. **[`PARCOURS_DEVIS.md`](PARCOURS_DEVIS.md)** : le parcours principal du client, de la demande de devis au paiement,
   et comment le menuisier le gère dans l'administration.
4. **`AGENTS.md`** : consignes pour les assistants de code (Next.js 16 diffère de ce qu'ils connaissent).

### Accès à se faire transmettre

| Service | Sert à |
|---|---|
| GitHub, organisation `ARCHI-MEUBLE` | Les deux dépôts, la CI du backend, la sauvegarde quotidienne |
| Vercel | Hébergement du site, variables d'environnement du frontend |
| Railway | Hébergement du backend et de la base PostgreSQL, variables du backend, volume `/data` |
| Stripe | Paiements (clés et webhook) |
| Resend | Envoi des e-mails |
| Calendly | Prise de rendez-vous |
| Crisp | Chat en ligne du site |
| Nom de domaine `archimeuble.com` | DNS du site et de l'envoi des e-mails |
| Un compte administrateur du site | L'espace d'administration, à l'adresse secrète `ADMIN_PATH` |

### Première journée

1. Installer les deux dépôts et lancer le site en local ([Installation en local](#installation-en-local)).
2. Créer un administrateur local et ouvrir l'administration.
3. Dessiner un meuble dans le configurateur, **demander un devis**, puis le traiter dans l'administration
   (« Demandes de devis ») : c'est le parcours le plus important du site.
4. Lancer les tests des deux dépôts.
5. Lire les [Points ouverts](#points-ouverts).

## Stack

| | |
|---|---|
| Framework | Next.js 16 (Pages Router, Turbopack), React 19, TypeScript |
| Styles | Tailwind CSS 4 — couleurs et typographie (Geist, Geist Mono) dans `styles/globals.css` |
| Composants | Radix UI (fenêtres, menus, onglets…), composants de base dans `src/components/ui/` |
| 3D | Three.js, React Three Fiber et Drei pour le configurateur ; `<model-viewer>` sur certaines pages |
| Paiement | Stripe Checkout (page hébergée par Stripe, créée par le backend : aucune clé Stripe côté frontend) |
| Tests | Vitest et Testing Library (jsdom) |
| Hébergement | Vercel (région Paris, `cdg1`) |

## Installation en local

Prérequis : **Node.js 20.9 ou plus récent**, **Docker** (pour le backend) et **Git**.

### Les deux dépôts côte à côte

Les deux dépôts doivent être dans le même dossier : le backend monte `../front/public/models` pour y écrire les fichiers
3D qu'il génère.

```
archimeuble/
├── back/    (backend PHP)
└── front/   (ce dépôt)
```

### 1. Lancer le backend

```bash
cd back
cp .env.example .env   # voir back/README.md pour les valeurs
docker compose up -d
```

Il démarre trois conteneurs. Au démarrage, le backend installe ses dépendances PHP et applique les migrations de la base.

| Conteneur | Adresse | Rôle |
|---|---|---|
| `archimeuble-backend` | http://localhost:8000 | API PHP et générateur 3D Python |
| `archimeuble-postgres` | port 5432 | Base de données PostgreSQL |
| `archimeuble-adminer` | http://localhost:8080 | Interface web de la base |

> **Attention :** si `back/.env` contient une vraie clé Resend, les e-mails partent vraiment, même en local (devis,
> confirmations…). Utilisez des adresses de test, ou laissez `RESEND_API_KEY` vide : les e-mails sont alors
> « simulés » et visibles dans l'administration.

### 2. Lancer le frontend

```bash
cd front
npm install
cp .env.example .env.local   # puis compléter les valeurs (voir ci-dessous)
npm run dev
```

Le site est sur http://localhost:3000.

### 3. Créer un administrateur

La base ne contient aucun compte administrateur. Avec les conteneurs lancés :

```bash
node scripts/set-admin-password.mjs            # l'e-mail et le mot de passe sont demandés
```

Le même script change le mot de passe d'un administrateur existant. L'administration est ensuite à
`http://localhost:3000/<ADMIN_PATH>/login` (voir [Administration](#administration)).

### Variables d'environnement

À mettre dans `.env.local`, qui n'est jamais commité. Sur Vercel, elles se règlent dans les paramètres du projet.

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_API_URL` | Adresse du backend PHP (`http://localhost:8000` en local) |
| `BACKEND_URL` | Adresse du backend pour le serveur Next seulement, si `NEXT_PUBLIC_API_URL` est vide |
| `ADMIN_PATH` | Chemin secret de l'administration — **indispensable pour y accéder**. Même valeur que `ADMIN_PATH` du backend (liens des e-mails envoyés à l'atelier). Ancien nom : `NEXT_PUBLIC_ADMIN_PATH`, encore lu côté serveur mais recopié dans le code des navigateurs : à renommer |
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
| `node scripts/set-admin-password.mjs` | Crée un administrateur ou change son mot de passe (base Docker locale) |

## Pages

| Adresse | Page |
|---|---|
| `/` | Accueil |
| `/models` | Modèles de meubles, par catégorie ; chaque modèle ouvre le configurateur |
| `/configurator/[id]` | Configurateur 3D d'un modèle (voir [Configurateur](#configurateur)) |
| `/ar` | Ouverture en réalité augmentée sur téléphone, depuis le QR code du configurateur |
| `/devis/[token]` | Devis envoyé au client : lecture, acceptation, puis suivi de la commande (voir `PARCOURS_DEVIS.md`) |
| `/paiement/[token]` | Lien de paiement (acompte, solde) : redirige vers la page de paiement Stripe Checkout |
| `/paiement/confirmation` | Retour de Stripe après paiement |
| `/demande-devis` | Demande de devis sans configurateur (avec pièces jointes) |
| `/contact-request` | Formulaire de contact |
| `/realisations`, `/realisations/[id]` | Réalisations de l'atelier, gérées dans l'administration |
| `/conseils`, `/conseils/[slug]` | Articles de conseils, rédigés dans l'administration |
| `/avis` | Avis clients et formulaire pour en laisser un |
| `/samples` | Commande d'échantillons de matériaux |
| `/catalogue`, `/catalogue/[id]` | Boutique (quincaillerie, accessoires) |
| `/cart`, `/checkout`, `/order-confirmation/[orderId]` | Ancien panier et commande avec compte client (voir [Points ouverts](#points-ouverts)) |
| `/mentions-legales`, `/confidentialite` | Pages légales |
| `/sitemap.xml`, `/llms.txt` | Plan du site pour les moteurs de recherche, présentation du site pour les assistants IA |

`/facades` (configurateur de façades seules) existe mais n'est liée depuis aucune page.

## Configurateur

`src/pages/configurator/[id].tsx`, en 7 étapes, définies dans `src/components/configurator/steps/steps.ts` (utiliser
les noms de `STEP`, jamais des numéros en dur) :

| # | Étape | Contenu |
|---|---|---|
| 1 | Dimensions | Largeur, profondeur, hauteur |
| 2 | Base & bords | Socle (aucun, pieds métal, socle bois) et bords arrondis |
| 3 | Division | Colonnes et étagères, en compteurs ou zone par zone |
| 4 | Portes & tiroirs | Portes, tiroirs, niches, montage des façades (applique ou encastré), plateau |
| 5 | Matières | Matière et couleur du meuble, puis d'une partie (portes, tiroirs, fond…) |
| 6 | Ouvertures | Poignées de tout le meuble, puis d'une porte ou d'un tiroir |
| 7 | Finitions | Éclairage, penderie, « En kit » ou « Posé par un artisan », récapitulatif |

Une bulle « ? » à côté du titre de chaque étape explique l'écran au client (`steps/helpContent.ts`). Ses textes citent
les libellés de l'écran : à mettre à jour quand l'écran change.

### Le meuble : un arbre de zones

Le meuble est un arbre de **zones** (`src/components/configurator/ZoneEditor/types.ts`) :

- une zone `leaf` est un compartiment : vide, tiroir, penderie, porte…
- une zone `vertical` est divisée en colonnes, une zone `horizontal` en étagères ;
- les proportions des parties sont dans `splitRatio` (2 parties) ou `splitRatios` (3 et plus), en pourcentages ;
- une porte peut couvrir un compartiment (`content`) ou tout un groupe de zones (`doorContent`).

Les étapes ne sont que des vues de ce même état. Les opérations sur l'arbre (diviser, redimensionner, poser une
façade, sélectionner, supprimer) sont dans `src/lib/configurator/`, chacune avec ses tests. Les modifications de l'arbre
passent par `useHistory` (`src/hooks/useHistory.ts`) : annuler / rétablir avec les boutons ou Ctrl+Z / Ctrl+Y. Les
dimensions du meuble n'y sont pas.

### Limites de fabrication

`src/lib/configurator/constraints.ts` regroupe toutes les limites physiques (en mm), réglables à un seul endroit :

| Limite | Valeur |
|---|---|
| Largeur du meuble | 30 cm à 5 m ; au-delà de 2,76 m (plaque de 2,80 m), une partie doit être séparée en colonnes |
| Hauteur (pieds compris) | 30 cm à 2,2 m |
| Profondeur | 20 à 80 cm |
| Colonne / casier | au moins 20 cm de large / 10 cm de haut |
| Étagère | 1 m de portée au plus |
| Porte (un vantail) | 15 à 60 cm |
| Tiroir | 20 cm à 1,2 m de large ; profondeur du meuble d'au moins 30 cm en applique, 33 cm en encastré (plus courte glissière du catalogue, 27 cm, plus la façade, le fond et le jeu : `drawerMinFurnitureDepthMm`, `drawerFacade.ts`) ; hauteur du compartiment d'au moins 8,55 cm (Merivox N), 10,8 cm (M), 14,6 cm (K) ou 20,9 cm (les trois E), voir `minHeightMm` dans `drawerModels.ts` |
| Penderie | 80 cm de haut et 50 cm de profondeur au moins, 1,2 m de large au plus |

Les options impossibles sont désactivées avec leur raison. Un meuble hors limites (session ancienne, meuble réduit
après coup…) est signalé, et n'est ni généré ni enregistré tant qu'il n'est pas corrigé. Le backend a ses propres
bornes de dimensions (`FurniturePriceCalculator::DIMENSION_LIMITS`) : à garder égales.

Un administrateur connecté voit en plus la case **« Ignorer les limites physiques »** : portes, tiroirs, penderies et
étagères de toute taille. Les dimensions du meuble et la taille minimale d'une case restent imposées.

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
(« Prix & livraison »).

Sous le prix (dans l'étape Finitions sur téléphone), le client choisit **« En kit »** ou **« Posé par un artisan »**
(`InstallationToggle.tsx`, enregistré dans `config_data.features.installation`). La pose est un pourcentage du prix du
meuble, réglé dans l'administration (« Prix & livraison » → « Livraison & pose »). La livraison est un frais à part.

### Partage et enregistrement

- **Partager** crée un lien `/configurator/[id]?partage=<code>` qui rouvre le meuble tel qu'il était.
- **Demander un devis** enregistre une demande, sans compte client (voir
  [Du configurateur à la commande](#du-configurateur-à-la-commande)).
- **Valider** enregistre la configuration d'un client connecté (onglet « Configurations » de « Gestion des
  commandes » dans l'administration).

### Réalité augmentée (« Voir chez moi »)

Le meuble est exporté depuis la scène 3D du configurateur (portes fermées, couleurs et textures comprises), pas depuis
le modèle du générateur Python (`src/lib/ar/`).

- **iPhone / iPad** : AR Quick Look, avec un fichier USDZ créé dans le navigateur.
- **Android** : Scene Viewer, avec un fichier GLB déposé sur le backend. Il ne fonctionne qu'en **https**, donc pas
  depuis `localhost`.
- **Ordinateur** : un QR code ouvre la page `/ar` sur le téléphone.

## Du configurateur à la commande

Le client a deux chemins. Le premier est le principal ; il est décrit en détail dans
[`PARCOURS_DEVIS.md`](PARCOURS_DEVIS.md).

```
1. DEVIS (sans compte client)
   Configurateur « Demander un devis » (ProjectRequestDialog)
     → configurations/share (code du meuble) + configurations/request (demande, prix estimé, adresses)
   Admin « Demandes de devis » → devis PDF envoyé par e-mail → /devis/<jeton>
     → le client accepte → commande + lien de paiement → /paiement/<jeton> → Stripe Checkout
     → webhook Stripe → commande payée, facture FAC-…, e-mails
   /devis/<jeton> devient la page de suivi ; l'atelier envoie ensuite le lien du solde.

2. ANCIEN PANIER (avec compte client)
   Configurateur « Valider » → generate (GLB et DXF) → configurations/save (statut en_attente_validation)
     Le backend recalcule le prix : le prix envoyé par le navigateur est ignoré.
   Admin : configuration validée (statut validee), prix ajusté si besoin
   Panier (cart/index, refusé si la configuration n'est pas validée) → orders/create → Stripe
```

Dans les deux cas, le paiement n'est accepté que si le montant reçu par Stripe est exactement celui de la commande.

## Format des prompts

Le backend décrit un meuble par un **prompt**, une chaîne de caractères que lit le générateur Python
(`back/python/procedure_real.py`). Le configurateur la construit à partir de l'arbre de zones
(`buildPromptFromZoneTree`) et sait la relire (`parsePromptToConfig`) : c'est elle qui est enregistrée avec chaque
modèle et chaque configuration. Tout le détail du meuble (couleurs, poignées, arrondis…) est aussi enregistré à part,
en JSON (`config_data`).

```
M1(largeur,profondeur,hauteur)EbF[S|S2]<zones>
```

| Code | Signification |
|---|---|
| `M1(1500,500,730)` | Création du meuble : largeur, profondeur, hauteur en mm |
| `E` | Enveloppe extérieure du meuble |
| `b` | Planche du bas |
| `F` | Planche de fond |
| `S` / `S2` | Socle métal / socle bois (rien : sans socle) ; `S2(h)` : socle bois de `h` mm |
| `V3(…)`, `H3(…)` | 3 colonnes (`V`) ou 3 étagères (`H`) de taille égale |
| `V[30,70](…)` | Colonnes en proportions (pourcentages) |
| `HI…`, `VI…` | Séparations invisibles : pas de planche entre les parties (piles de tiroirs) |
| `T`, `To` | Tiroir, tiroir push |
| `D` | Penderie |
| `c` | Passe-câble |
| `Pg`, `Pd`, `P2` | Porte ouvrant à gauche, à droite, double porte |
| `Pm`, `Po`, `Pc` | Porte vitrée, porte push, porte coulissante |
| `1` à `4` après une porte ou un tiroir | Poignée : barre verticale, barre horizontale, bouton, encastrée |
| `P2(H2(,))` | Porte posée sur tout un groupe de zones |

Dans un groupe, les parties sont séparées par des virgules ; une partie vide est un compartiment vide. Les étagères
(`H`) sont écrites **du bas vers le haut**, les colonnes (`V`) de gauche à droite.

Exemple : `M1(1000,400,2000)EbFSV[33,33,34](,T,H2(,D))` — meuble de 1 m × 40 cm × 2 m sur socle métal, en trois
colonnes : la première vide, la deuxième avec un tiroir, la troisième en deux étagères avec une penderie en haut.

Le générateur connaît aussi `M2` (meuble sous mansarde) et `M3` (meuble sous escalier), avec deux hauteurs :
`M2(largeur,profondeur,petite hauteur,grande hauteur)`. Le configurateur ne les propose pas aujourd'hui.

## Visualisation 3D et fichiers générés

- **Configurateur** : la 3D est calculée dans le navigateur avec React Three Fiber (`src/components/configurator/`),
  à partir de l'arbre de zones. Elle se met à jour instantanément, sans passer par le backend.
- **Génération** : à l'enregistrement, le prompt est envoyé au générateur du backend (`apiClient.generate` →
  `/api/generate`), qui produit le fichier 3D **GLB** et le plan de découpe **DXF** pour l'atelier. Le serveur limite
  le nombre de générations par visiteur. Les GLB sont écrits dans `public/models/` (dossier monté par Docker) et
  servis à l'adresse `/models/…`.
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
   Des fichiers à part regroupent les appels d'un domaine : `quoteApi.ts` (devis), `pricingAdminApi.ts` (grille de
   prix), `orderAdminApi.ts`, `invoiceAdminApi.ts`, `handleModelsApi.ts`, `adviceAdminApi.ts`, `shippingApi.ts`.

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

Les comptes administrateurs et la session sont gérés par le backend (PostgreSQL), avec un cookie de session. Pour créer
le premier compte : `node scripts/set-admin-password.mjs` en local, et l'API confidentielle décrite dans
`back/README.md` en production.

### Sections

Les sections sont définies dans `src/components/admin/dashboardSections.ts` et rangées dans la barre latérale
(`AdminSidebar.tsx`). Lien direct vers une section : `…/dashboard?section=<nom>`.

| Groupe | Section | Contenu |
|---|---|---|
| Gestion | Prix & livraison | Grille de prix du meuble sur mesure, matières, livraison, pose (en % du prix du meuble), acompte, fourchette |
| | Modèles | Modèles de meubles et leurs catégories |
| | Catalogue & pièces | Articles de la boutique et leurs variantes |
| | Façades | Façades vendues seules |
| | Poignées | Modèles de poignées du configurateur (cotes du fabricant, photos, import / export Excel) |
| | Matériaux & couleurs | Matières, couleurs, prix au m² et échantillons |
| Commandes | Demandes de devis | Demandes, devis, réponses des clients, messages de contact (voir `PARCOURS_DEVIS.md`) |
| | Gestion des commandes | Commandes, liens de paiement, et onglet « Configurations » des clients |
| | Paiements | Transactions Stripe |
| | Facturation | Identité du vendeur sur les devis et factures, registre des factures émises |
| Organisation | Calendrier, Demandes de RDV | Rendez-vous (Calendly) |
| Site | Avis clients | Modération des avis |
| | Réalisations | Projets de la page Réalisations, avec leurs photos |
| | Conseils | Articles de conseils, avec texte et images |
| | Paramètres | Mot de passe, modèles d'e-mails |

### Grille de prix

« Prix & livraison » modifie la table `pricing_config` du backend. Chaque ligne a une unité (€, €/m², %, coefficient…)
qui décide de la saisie et de ses bornes (`src/components/admin/pricing/gridUnits.ts`, mêmes bornes que le backend).
Les onglets et leurs explications sont dans `src/components/admin/pricing/gridTabs.ts`. Pour ajouter un paramètre :
une migration du backend qui insère la ligne, le calcul qui la lit côté PHP, puis éventuellement une aide dans
`PARAM_HELP`.

### Créer ou modifier un modèle

Un modèle se dessine **dans le configurateur**, ouvert depuis « Modèles » en mode administration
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
├── scripts/             set-admin-password.mjs (administrateur local)
└── src/
    ├── pages/           une page par fichier ; pages/api : routes qui relaient le backend
    ├── components/      un dossier par partie du site : home, models, configurator, quote (page du devis),
    │                    devis, catalogue, samples, realisations, advice, avis, checkout, ar, admin,
    │                    shared, ui (composants de base)
    ├── hooks/           useHistory (annuler / rétablir), useCartCount (compteur du panier)…
    ├── lib/
    │   ├── apiClient.ts       appels au backend depuis le navigateur
    │   ├── backendServer.ts   appels au backend depuis le serveur Next
    │   ├── configurator/      arbre de zones, façades, limites de fabrication, correction automatique, prompts
    │   ├── ar/                export du meuble et ouverture de la réalité augmentée
    │   ├── quoteApi.ts        devis : types, statuts, appels, échéancier
    │   ├── pricing.ts         affichage de l'estimation de prix
    │   └── seo.ts             référencement
    └── proxy.ts         accès à l'administration par son chemin secret
```

## Conventions

- **Français** pour tout ce que lit le client et pour les commentaires du code. Les commentaires expliquent le
  *pourquoi* d'un choix (souvent une demande de l'atelier) : les garder à jour.
- **Tests à côté du code** : `quelquechose.test.ts` à côté de `quelquechose.ts`. Toute logique du configurateur
  (`src/lib/configurator/`) a ses tests.
- **Une seule source de vérité pour le prix** : le backend. Ne jamais calculer un prix dans le frontend.
- **Next.js 16** diffère des versions précédentes (fichier `src/proxy.ts` au lieu de `middleware.ts`, par exemple) :
  la documentation de la version installée est dans `node_modules/next/dist/docs/`.

## Branches et déploiement

| Branche | Rôle |
|---|---|
| branches personnelles (`Mathis-test`, `Alexis`…) | Développement ; fusion dans `dev` par pull request |
| `dev` | Branche principale du développement |
| `staging` | Recette, mise à jour depuis `dev` par pull request |
| `prod` | Production, mise à jour depuis `staging` par pull request |
| `main` | Ancienne branche de production, **figée depuis le 30/10/2026** : ne plus l'utiliser |

Le backend suit le même chemin (`dev` → `staging` → `prod`). Vercel déploie chaque branche poussée ; la branche
servie sur www.archimeuble.com se règle dans Vercel (Settings → Git → Production Branch). `vercel.json` cite encore
`main` et `server_test`, deux branches qui ne servent plus.

Avant de mettre en production une fonctionnalité qui touche aux deux dépôts, déployer **d'abord le backend** : le
frontend appelle des routes qui doivent déjà exister. Le backend applique ses migrations tout seul au démarrage.

## Tests

```bash
npm test                 # tous les tests (fichiers *.test.ts(x) à côté du code testé)
npm run test:watch       # en continu pendant le développement
npm run lint
npx tsc --noEmit         # vérification des types
```

Sous Windows, lancer les tests depuis un terminal ouvert dans `C:\…` (C majuscule) : depuis le terminal de VS Code,
dont le chemin commence par `c:\`, tous les fichiers échouent avec « Cannot read properties of undefined (reading
'config') ».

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
| Un nouveau réglage de prix n'apparaît pas dans l'administration | La migration du backend n'est pas appliquée : `docker exec archimeuble-backend php bin/console migrate` |

## Points ouverts

À la date du 10/12/2026, ce qui reste à faire ou à décider :

**Avant d'accepter de vrais clients**
- Remplir l'identité du vendeur dans Admin → Facturation (SIREN, statut, TVA, assurance). Rien n'empêche d'envoyer un
  devis ou une facture sans elle, et les factures, numérotées en série continue, ne se modifient plus.
- Poser `FRONT_PROXY_SECRET` (même valeur sur Vercel et Railway) et un `ADMIN_PATH` aléatoire, jamais publié
  (pas celui de `.env.example`), sur Vercel et Railway.
- Faire valider par l'atelier les prix par défaut de la grille (pose à 10 % du prix du meuble, rail de porte
  coulissante, tiroirs…) et les limites de fabrication.

**À décider**
- Page de conditions générales de vente : elle n'existe pas ; le texte doit venir d'ArchiMeuble.
- Ancien panier (échantillons, catalogue, façades, configurations « Valider ») : le garder ou le retirer.
- Branche `main` et `vercel.json` : confirmer dans Vercel quelle branche sert la production, puis nettoyer.

**Limites connues**
- Si un client répond directement à un e-mail, sa réponse arrive dans la boîte mail de l'atelier, pas dans
  l'administration.
- Le générateur Python partage en deux caissons tout meuble de plus de 1 m : une porte sur tout le meuble y devient
  deux portes, alors que la 3D du configurateur en montre une.
