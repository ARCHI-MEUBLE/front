# Parcours d'achat : demande → devis → acceptation → paiement

Ce document décrit comment un client passe de son meuble configuré à une commande payée, et comment le menuisier (le « chef ») gère chaque étape depuis l'admin. Mis en place le 30/11/2026 (migration `0021_quotes`), adresses ajoutées ensuite (migration `0028_quote_request_addresses`).

## En une phrase

Le client **demande un devis**. Le chef y **répond dans l'admin**, par un devis, un message ou un refus. Le client **accepte le devis en ligne**, ce qui crée la commande, puis **paie** l'acompte ou la totalité. La page du devis devient ensuite la **page de suivi** de la commande. Le client n'a jamais besoin de compte : le lien reçu par e-mail suffit.

## Le parcours, étape par étape

| # | Qui | Où | Ce qui se passe |
|---|---|---|---|
| 1 | Client | Configurateur, bouton **« Demander un devis »** | Il donne son prénom, son nom, son e-mail et le lieu de pose du meuble (une adresse, ou au moins la ville), obligatoires, et son adresse s'il coche « J'habite à une autre adresse » ; un téléphone et un message sont facultatifs. La demande est **enregistrée** avec le lien du meuble et le prix estimé. Le chef reçoit un e-mail avec un bouton vers la demande dans l'admin, et le client un accusé de réception. |
| 2 | Chef | Admin → **Demandes de devis** | La demande apparaît comme « Nouvelle ». Sa fiche montre le client, son message, le meuble (bouton pour l'ouvrir en 3D, fiche technique à copier) et l'historique. |
| 3 | Chef | Fiche de la demande | Il a 4 réponses possibles : **Préparer le devis**, **Message au client** (une question par e-mail), **Refuser** (e-mail poli avec un motif facultatif) ou **Classer sans suite**. Il peut aussi ajouter une **note interne**. |
| 4 | Chef | Fenêtre « Préparer le devis » | Elle est déjà remplie : nom du meuble, prix estimé, livraison calculée, acompte par défaut de la grille de prix. Il ajuste le prix, la livraison (0 = comprise), l'acompte (0 = paiement intégral), le **délai**, la **validité** et un mot pour le client. Il peut vérifier l'**aperçu PDF**, puis cliquer sur **Envoyer**. |
| 5 | Client | E-mail « Votre devis ArchiMeuble n° DEV-… » | Le devis est joint en PDF, avec un bouton **« Voir et accepter le devis »** vers `/devis/<jeton>`. |
| 6 | Client | Page `/devis/<jeton>` | Il voit le devis complet. Il peut : **Accepter**, en saisissant ses adresses, son nom tapé en guise de signature et en cochant la case « Bon pour accord » (avec la mention qu'un meuble sur mesure n'ouvre pas de droit de rétractation) ; **Demander une modification**, par un message ; ou **Refuser**, avec un motif facultatif. |
| 7a | Système | À l'acceptation | La **commande est créée** (client, meuble figé, montants, acompte), avec un **lien de paiement**. Le client est envoyé directement sur `/paiement/<jeton>`. Le chef est prévenu par une notification et un e-mail. |
| 7b | Chef | Après une demande de modification | La demande passe en « Modification demandée ». Il envoie une **nouvelle version** du devis : l'ancienne est marquée « remplacée », et son lien renvoie vers la nouvelle. |
| 8 | Client | `/paiement/<jeton>` (Stripe) | Il paie l'acompte ou la totalité. Ensuite, comme avant : **facture** `FAC-…` émise, e-mail de confirmation avec la facture en pièce jointe, notification au chef. |
| 9 | Client | `/devis/<jeton>` (même lien) | Il suit sa commande : étapes (devis signé, acompte payé, fabrication, solde, livraison), factures à télécharger, et bouton **« Payer le solde »** quand le chef l'a demandé. |
| 10 | Chef | Admin → Commandes → « Lien de paiement » | Quand le meuble est prêt, il envoie le lien du **solde**. Le client le reçoit par e-mail, et le bouton apparaît aussi sur sa page de suivi. |

## Schéma de l'échange

```mermaid
sequenceDiagram
    actor C as Client
    participant F as Site (front Next.js)
    participant B as Back (PHP)
    participant DB as PostgreSQL
    actor A as Chef (admin)

    C->>F: Configurateur → « Demander un devis »
    F->>B: POST configurations/share + configurations/request
    B->>DB: quote_requests (status new)
    B-->>A: E-mail « Nouvelle demande » + notification
    B-->>C: E-mail d'accusé de réception

    A->>F: Admin → Demandes de devis → Préparer le devis
    F->>B: POST admin/quotes
    B->>DB: quotes (DEV-AAAA-NNNNN, PDF figé, jeton) · demande → quoted
    B-->>C: E-mail + PDF + lien /devis/<jeton>

    C->>F: Ouvre /devis/<jeton>
    F->>B: GET quote/index (1re ouverture notée dans l'historique)

    alt Le client accepte
        F->>B: POST quote/accept (adresses, signature, case cochée)
        B->>DB: devis accepted · commande + lien de paiement
        B-->>A: Notification + e-mail « Devis accepté »
        F->>C: Redirection vers /paiement/<jeton>
        C->>B: Paiement Stripe (webhook + vérification)
        B->>DB: commande payée · facture FAC-…
        B-->>C: E-mail de confirmation + facture
    else Le client demande une modification
        F->>B: POST quote/change
        B-->>A: Notification + e-mail · demande → changes_requested
        A->>B: Nouvelle version du devis (l'ancienne est remplacée)
    else Le client refuse
        F->>B: POST quote/decline
        B-->>A: Notification + e-mail · demande → declined
    end
```

## Statuts

**Demande** (`quote_requests.status`), visibles en pastilles dans l'admin :

| Statut | Libellé dans l'admin | Signification |
|---|---|---|
| `new` | Nouvelle | À traiter par le chef |
| `quoted` | Devis envoyé | En attente de la réponse du client |
| `changes_requested` | Modification demandée | Le client attend une nouvelle version |
| `accepted` | Devis accepté | Commande créée : la suite se gère dans Commandes |
| `declined` | Refusée par le client | Le client a refusé le devis |
| `refused` | Refusée par vous | Le chef a refusé la demande |
| `closed` | Sans suite | Classée par le chef (peut être rouverte) |

**Devis** (`quotes.status`, plus l'état « expiré » calculé à la lecture) :

| État | Signification |
|---|---|
| `sent` | En attente de réponse : peut être accepté, refusé ou modifié |
| `expired` | Date de validité dépassée : il ne peut plus être accepté, mais le client peut demander une nouvelle proposition |
| `accepted` | Signé par le client : la commande existe |
| `declined` | Refusé par le client |
| `superseded` | Remplacé par une version plus récente |
| `withdrawn` | Retiré : le chef a refusé ou classé la demande |

## Règles importantes

- **Numérotation :** les devis suivent une série annuelle continue `DEV-2026-00001`, gérée par le même compteur que les factures (`invoice_counters`). Le PDF et une copie des données sont **figés** à l'envoi : modifier plus tard les réglages ou le meuble ne change pas un devis déjà envoyé.
- **Versions :** un nouvel envoi sur la même demande crée la version 2, 3… Les versions précédentes en attente deviennent « remplacées ». Une seule version peut être acceptée.
- **Double clic et concurrence :** l'acceptation est atomique (une seule requête SQL réussit). Un second envoi du formulaire renvoie le même lien de paiement, sans créer de deuxième commande.
- **Montants :** l'acompte et le solde sont calculés par la même fonction que celle des commandes (`PaymentStrategyRepository::split`). Le devis annonce donc exactement ce que Stripe encaissera. Le paiement est refusé si le montant reçu ne correspond pas (contrôle existant).
- **Meuble modifié :** si le chef change le meuble (dans le configurateur, puis « Partager »), il colle le nouveau lien dans le devis. La commande reprendra ce meuble-là.
- **Demande refusée ou classée :** un devis en attente est retiré. Le client ne peut plus l'accepter.
- **Suppression :** le bouton « Supprimer » efface la demande, ses fichiers et son historique (droit à l'effacement). Il est impossible une fois la commande créée.

## E-mails envoyés

Tous passent par le journal `email_log`. En local, sans clé Resend, ils sont « simulés » et visibles dans la carte « E-mails au client » d'une commande.

| Déclencheur | Destinataire | Objet |
|---|---|---|
| Demande envoyée | Chef | Nouvelle demande de projet – Nom (bouton vers l'admin) |
| Demande envoyée | Client | Nous avons bien reçu votre demande |
| Devis envoyé ou renvoyé | Client | Votre devis ArchiMeuble n° DEV-… (PDF joint) |
| Message du chef | Client | Votre projet de meuble sur mesure |
| Refus du chef | Client | Votre demande de devis |
| Devis accepté, refusé ou modification demandée | Chef | Devis accepté / Devis refusé / Modification demandée DEV-… |
| Paiement reçu | Client et chef | Confirmation de commande (facture jointe), comme avant |

Les e-mails de commande (confirmation, changement de statut, échec de paiement) pointent désormais vers `/devis/<jeton>` quand la commande vient d'un devis. Avant, ils menaient à `/order-confirmation/<id>`, qui demandait un code de connexion.

## Architecture technique

### Base de données (migration `0021_quotes`)

- **`quote_requests`** (table existante, complétée) : `source` (`configurator` ou `form`), `share_code` (lien du meuble), `estimated_price`, `order_id`, et les nouveaux statuts.
- **`quotes`** : numéro, version, jeton public, statut, meuble (`share_code`, `configurator_id`, nom, désignation), montants (prix, livraison, total, % d'acompte), délai, date de validité, mot du chef, copie figée (`snapshot`, avec la configuration du meuble), PDF en base64, dates d'envoi, d'ouverture et de décision, signature (nom et IP), motif de refus, `order_id`.
- **`quote_request_events`** : l'historique affiché dans l'admin (`note`, `message`, `quote_sent`, `quote_viewed`, `quote_accepted`, `quote_declined`, `change_requested`, `refused`, `closed`, `reopened`).

### Routes du back

| Route | Accès | Rôle |
|---|---|---|
| `POST configurations/request` | Public | Enregistre la demande du configurateur |
| `GET admin/quote-requests` (`?status=`, `?id=`) | Admin | Liste avec compteurs, ou fiche complète |
| `POST admin/quote-requests/action` | Admin | `note`, `message`, `refuse`, `close`, `reopen` |
| `POST admin/quote-requests/delete` | Admin | Effacement de la demande |
| `POST admin/quotes` | Admin | Crée et envoie un devis (ou une nouvelle version) |
| `POST admin/quotes/preview` | Admin | Aperçu PDF sans numéro ni envoi |
| `POST admin/quotes/resend` | Admin | Renvoie l'e-mail d'un devis en attente |
| `GET admin/quotes/download?id=` | Admin | PDF du devis |
| `GET quote/index?token=` | Jeton | Devis et suivi de la commande |
| `GET quote/pdf?token=` | Jeton | PDF du devis |
| `GET quote/invoice?token=&id=` | Jeton | Facture de la commande de ce devis |
| `POST quote/accept` | Jeton | Acceptation : crée la commande et le lien de paiement |
| `POST quote/decline` | Jeton | Refus |
| `POST quote/change` | Jeton | Demande de modification |

Les routes publiques en POST sont limitées à 20 requêtes par heure et par IP. Le jeton fait 48 caractères hexadécimaux : il est impossible à deviner.

### Code

**Back (`../back`)**
- `src/Domain/Quote/` : `QuoteDraft` (validation et brouillon), `QuoteDocumentBuilder` (contenu du devis, échéancier, conditions), `QuoteIssuer` (numéro, PDF, envoi), `QuoteAcceptance` (accepter, refuser, demander une modification), `QuoteOrderFactory` (création de la commande), `QuotePublicView` (page client et suivi), `QuoteRequestDetails` et `QuoteRequestActions` (admin), `QuoteState` (états et expiration), routes `AdminQuoteRoutes` et `PublicQuoteRoutes`.
- `src/Infrastructure/Invoice/FpdfQuoteRenderer.php` : le PDF, qui réutilise le tableau des factures.
- `src/Infrastructure/Mail/QuoteMailer.php`, `src/Domain/Email/QuoteEmails.php`, `CustomerEmailLayout.php` : les e-mails.
- `src/QuoteRouteRegistry.php` : le branchement de l'ensemble.

**Front (ce dépôt)**
- `src/lib/quoteApi.ts` : types, libellés des statuts, appels aux API admin et publiques, calcul de l'échéancier (le même que celui du back).
- `src/components/admin/requests/` : `RequestsBoard` (liste et filtres), `RequestDetailPanel` (fiche), `QuoteEditorDialog`, `RequestTextDialog`, `RequestTimeline`, `StatusPill`.
- `src/pages/devis/[token].tsx` et `src/components/quote/` : la page client (devis, acceptation, réponses, suivi).
- `src/components/configurator/ProjectRequestDialog.tsx` : le formulaire de demande.
- `src/pages/paiement/` : la page de paiement aux couleurs du site, et la confirmation qui renvoie vers le suivi.
- Lien direct vers une demande : `…/dashboard?section=leads&request=<id>` (utilisé dans les e-mails au chef).

## Légal et RGPD

- **Sur le devis :** identité du vendeur (réglages « Facturation »), client, désignation, prix HT, TVA et TTC, livraison, échéancier, délai de fabrication et de livraison, date de validité, **absence de droit de rétractation** pour un meuble sur mesure (art. L221-28 3° du code de la consommation), garantie légale et assurance, cadre « Bon pour accord ».
- **Preuve de l'accord :** le nom tapé, la date, l'heure et l'IP sont enregistrés avec le devis.
- **Conservation :** une demande sans commande est purgée automatiquement 3 ans après le dernier échange (purge quotidienne existante). Une demande devenue commande est gardée avec elle. La politique de confidentialité a été complétée (échanges, signature, IP).
- **À compléter avant le premier devis réel :** les mentions encore vides dans Admin → Facturation (SIREN, statut, TVA, assurance). Elles figurent sur les devis comme sur les factures.

## Ce qui reste à faire

- **CGV :** il n'existe pas de page de conditions générales de vente. La case à cocher porte sur le devis et ses conditions, ce qui couvre l'essentiel, mais une page CGV reste recommandée. Son texte doit être rédigé ou validé par ArchiMeuble.
- **Réponses e-mail du client :** s'il répond directement à un e-mail, sa réponse arrive dans la boîte mail du chef, pas dans l'admin. Le bouton « Demander une modification » de la page du devis, lui, arrive bien dans l'admin.
- **Ancien panier** (échantillons, catalogue, façades avec connexion) : rien n'a été changé. Il reste à décider s'il faut le supprimer ou le garder.
- **Demandes reçues par téléphone :** la fenêtre « Commande depuis une demande » (Commandes) reste disponible pour créer une commande sans passer par un devis.

## Tester en local

1. Back : `docker exec archimeuble-backend php bin/console migrate` (le conteneur applique aussi les migrations à chaque démarrage).
2. Configurateur → « Demander un devis » avec une adresse de test.
3. Admin → Demandes de devis → la demande → Préparer le devis → Envoyer.
4. Copier le lien « Page du client » de la carte Devis et l'ouvrir dans une fenêtre privée.
5. Accepter : on arrive sur le paiement. Le formulaire de carte n'apparaît qu'avec les clés Stripe de test (`STRIPE_SECRET_KEY` côté back), absentes en local.

Tests automatiques : `QuoteFlowTest` et `QuoteRequestAdminTest` (contrat, back), `QuoteDocumentTest` (unitaire, back), `quoteApi.test.ts`, `QuoteEditorDialog.test.tsx`, `QuoteAcceptForm.test.tsx` et `ProjectRequestDialog.test.tsx` (front).
