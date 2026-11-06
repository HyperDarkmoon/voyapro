# VoyaPro — Blueprint fonctionnel et technique

> **VoyaPro** est une PWA de pilotage d’une activité de voyages : réservations, hôtels, clients, agences partenaires B2B, paiements, factures et modules d’intelligence locales.
>
> Version du document : `0.2` · Dernière mise à jour : octobre 2026
>
> Statut : démonstration fonctionnelle local-first ; backend Next.js + MongoDB optionnel, synchronisation explicite.
>
> User stories, statuts d’avancement, APIs gratuites et backlog : [`USER_STORIES.md`](USER_STORIES.md).
>
> Backend de la phase 1 (sessions, espaces de travail, Stripe, Gemini) : [`BACKEND_PLAN.md`](BACKEND_PLAN.md).

---

## 1. Vision

Donner à une équipe opérations (2 à 30 personnes) une vision unique et immédiatement actionnable de son activité, sur mobile comme sur desktop, **même sans connexion**.

Trois promesses :

1. **Tout voir** — occupation, arrivées, départs, encaissements, impayés, performance des partenaires.
2. **Tout faire** — créer/modifier/annuler une réservation, encaisser, facturer, activer une agence, ajuster un tarif.
3. **Décider** — un copilote local transforme les données en prévisions, alertes et recommandations applicables.

### Non-objectifs du MVP

- Comptabilité générale ou paie.
- Réservation en ligne exposée aux voyageurs (le canal « online » est un attribut de réservation).
- Multi-tenant, rôles/permissions serveur, facturation SaaS.
- Intégration GDS/Channel manager réelle (connecteurs simulés par le modèle de données).

---

## 2. Personas

| Persona | Rôle | Besoins | Écrans privilégiés |
| --- | --- | --- | --- |
| **Responsable opérations** | Pilote l’activité au quotidien | Occupation du jour, priorités, trésorerie, arbitrages tarifaires | Accueil, Copilote, Réglages |
| **Ines — Agent de réservation** | Crée et suit les séjours | Recherche client/hôtel, disponibilité, options, encaissement | Réservations, Hôtels, Clients |
| **Karim — Comptable / finance** | Encaisse et relance | Soldes, historique, factures, retards | Finances, fiche réservation |
| **Sonia — Responsable partenariats** | Anime le réseau B2B | Contrats, commissions, volumes, suspensions | Agences, Copilote |

**Utilisateur de démonstration :** compte Responsable opérations (`admin@admin.com`).

---

## 3. Périmètre fonctionnel

| Module | Fonctions incluses |
| --- | --- |
| **Accueil** | KPI (CA du mois, réservations actives, reste à encaisser, retards), anneau d’occupation, prévision 7 jours, signaux du copilote, prochains séjours, actions rapides, installation PWA |
| **Réservations** | Liste filtrable/recherchable, création, édition, détail, confirmation, check-in/check-out, no-show, annulation avec remboursement, encaissement, génération de facture |
| **Hôtels** | Liste, création, édition, détail, tarif public, capacité, équipements, disponibilité du jour, prévision d’occupation, conseil tarifaire, archivage |
| **Clients** | Liste, création, édition, détail, coordonnées, type (particulier/entreprise), fidélité, agence rattachée, historique de séjours et dépenses |
| **Agences B2B** | Liste, création, édition, détail, activation/suspension, contrat, commission, volumes, clients et réservations rattachés |
| **Finances** | Onglets paiements/factures, historique des transactions, encaissement, soldes, statuts de facture, facture imprimable, marquage payé, annulation |
| **Copilote** | Chat local à intentions, prévisions d’occupation/revenus, conseil tarifaire applicable, risques d’annulation, signaux business |
| **Réglages** | Profil, installation PWA, état du service worker, stockage local, export JSON, réinitialisation, feuille de route |
| **Transverse** | Mode hors ligne, file d’écriture locale, navigation mobile/desktop, états vides, confirmations, toasts, impression |

---

## 4. Modèle de domaine

### 4.1 Diagramme entité-association

```mermaid
erDiagram
    CLIENT ||--o{ BOOKING : "réserve"
    AGENCY ||--o{ CLIENT : "apporte"
    AGENCY ||--o{ BOOKING : "intermédiaire"
    HOTEL ||--o{ BOOKING : "héberge"
    BOOKING ||--o{ PAYMENT : "règle"
    BOOKING ||--o{ INVOICE : "facture"

    CLIENT {
        string id PK
        string firstName
        string lastName
        string email
        string phone
        string city
        string country
        string type "individual | corporate"
        string tier "standard | silver | gold"
        string agencyId FK
        string notes
        datetime createdAt
    }

    AGENCY {
        string id PK
        string name
        string contactName
        string email
        string phone
        string city
        string country
        float commissionRate "0–0.5"
        string status "active | pending | suspended"
        date contractStart
        string notes
        datetime createdAt
    }

    HOTEL {
        string id PK
        string name
        string city
        string country
        string address
        int stars
        string description
        string[] amenities
        float basePrice "tarif/nuit HT"
        int roomsTotal
        float rating "0–5"
        string status "active | draft | archived"
        string tone "visuel"
        datetime createdAt
    }

    BOOKING {
        string id PK
        string reference "VPY-YYYY-NNNN"
        string clientId FK
        string hotelId FK
        string agencyId FK "nullable"
        date checkIn
        date checkOut
        int guests
        int rooms
        string status
        float nightlyRate "snapshot"
        float subtotal
        float taxes
        float total
        float paid
        string channel "direct | agency | online"
        string notes
        datetime createdAt
        json cancellation "at, reason, refund"
    }

    PAYMENT {
        string id PK
        string reference
        string bookingId FK
        float amount
        string method "card | cash | transfer | agency_credit"
        string status "paid | pending | refunded"
        datetime paidAt
        string note
    }

    INVOICE {
        string id PK
        string number "VPY-YYYY-NNNN"
        string bookingId FK
        string clientId FK
        date issuedAt
        date dueAt
        string status "draft | sent | paid | overdue | cancelled"
        json lines "label, quantity, unitPrice"
        float subtotal
        float taxes
        float total
        float paid
        string notes
    }
```

### 4.2 Choix structurants

- **Montants en millimes arrondis** (entiers TND) pour éviter les erreurs de flottants à l’affichage.
- **Tarif figé à la réservation** (`nightlyRate`) : un changement de tarif hôtel ne réécrit pas l’historique.
- **Paiements = source de vérité** de l’encaissement ; `booking.paid` et `invoice.paid` en sont des projections maintenues par le store.
- **Annulation** conserve la trace (`cancellation`) et crée un paiement `refunded` si remboursement.
- **Une facture active maximum par réservation** ; les factures annulées restent dans l’historique.
- **Suppression protégée** : une entité référencée ne peut pas être supprimée (archivage/suspension à la place).

---

## 5. Règles métier

### 5.1 Tarification et taxes

```
sous_total       = tarif_nuit × nuits × chambres
taxes            = arrondi(sous_total × 10 %)
total            = sous_total + taxes
```

- TVA de démonstration : **10 %** (constante `VAT_RATE` dans `src/lib/domain.ts`).
- Devise : **TND**, format `fr-FR`.
- Le tarif appliqué est celui de l’hôtel au moment de la création (ou de l’édition, qui recalcule avec le tarif courant).
- La facture reprend une ligne « Hôtel — N nuits × M chambres » avec `quantity = nuits × chambres` et `unitPrice = tarif_nuit`.

### 5.2 Disponibilité

- Capacité de l’hôtel = `roomsTotal`.
- Pour chaque nuit de l’intervalle `[checkIn, checkOut)`, on compte les chambres déjà réservées par les séjours **actifs** (pending, confirmed, checked_in).
- Une réservation est refusée si, sur au moins une nuit, `chambres réservées + chambres demandées > roomsTotal`.
- L’édition exclut la réservation en cours du calcul.
- Le statut `pending` **bloque** la chambre (option commerciale).
- Une réservation annulée, no-show ou terminée ne bloque plus.

### 5.3 Cycle de vie d’une réservation

```mermaid
stateDiagram-v2
    [*] --> pending: création sans confirmation
    [*] --> confirmed: création confirmée
    pending --> confirmed: confirmation manuelle
    pending --> confirmed: paiement intégral automatique
    pending --> cancelled: annulation
    confirmed --> checked_in: arrivée
    confirmed --> cancelled: annulation
    checked_in --> checked_out: départ
    confirmed --> no_show: non-présentation
    checked_in --> no_show: cas exceptionnel
    cancelled --> [*]
    checked_out --> [*]
    no_show --> [*]
```

Transitions autorisées :

| Depuis | Vers |
| --- | --- |
| `pending` | `confirmed`, `cancelled` |
| `confirmed` | `checked_in`, `cancelled`, `no_show` |
| `checked_in` | `checked_out`, `no_show` |

Toute autre transition est refusée avec un message explicite. Une réservation `cancelled`, `checked_out` ou `no_show` n’est plus éditable.

### 5.4 Politique d’annulation et remboursement

| Délai avant arrivée | Remboursement du montant payé |
| --- | --- |
| ≥ 48 h | **100 %** |
| 24 h à 48 h | **50 %** |
| < 24 h ou séjour commencé | **0 %** |

- Le remboursement est plafonné à `booking.paid`.
- Il génère un paiement `status: refunded` et décrémente `booking.paid`.
- La facture liée passe en `cancelled` avec `paid: 0`.
- Motif par défaut : « Annulation client ».

### 5.5 Paiements

- Montant strictement positif, inférieur ou égal au solde restant.
- Un paiement sur réservation annulée est refusé.
- Un paiement intégral sur une option `pending` la **confirme automatiquement**.
- Chaque paiement met à jour la facture liée (si elle existe) et recalcule son statut.
- Moyens : carte, espèces, virement, crédit agence.
- **Aucun remboursement manuel** dans le MVP : il passe par l’annulation.

### 5.6 Factures

- Numérotation séquentielle annuelle : `VPY-YYYY-NNNN`.
- Échéance par défaut : **J+15**.
- Statut effectif calculé :
  - `cancelled` si annulée ;
  - `paid` si `paid ≥ total` ;
  - `overdue` si `dueAt < aujourd’hui` et non soldée ;
  - sinon statut stocké (`draft`, `sent`).
- Impossible de facturer une réservation annulée.
- Impossible de créer une deuxième facture active pour la même réservation.
- « Marquer payée » encaisse le solde par virement via `recordPayment`.
- Une facture soldée n’est plus modifiable.
- La vue facture est imprimable (styles `@media print`, bouton d’impression, mise en page A4).

### 5.7 Agences B2B

- Une agence doit avoir un **nom** et un **e-mail valide**.
- Commission entre **0 % et 50 %**.
- Activation impossible sans **date de début de contrat**.
- Une agence `suspended` ne peut plus être choisie pour une nouvelle réservation.
- Suppression bloquée si des clients ou réservations y sont rattachés (suspendre à la place).
- Le volume d’une agence = total des réservations actives rattachées ; la commission est une donnée contractuelle affichée, non déduite automatiquement du CA dans le MVP.

### 5.8 Hôtels

- Nom obligatoire, capacité ≥ 1, tarif ≥ 0.
- Réduction de capacité refusée si des séjours en cours/à venir existent.
- Suppression bloquée dès qu’une réservation référence l’hôtel (archiver à la place).
- Statuts : `active` (commercialisé), `draft` (en préparation), `archived` (hors catalogue).
- Un hôtel archivé reste consultable et son historique est préservé.

### 5.9 Clients

- Prénom, nom et e-mail valides obligatoires.
- E-mail unique (hors client en cours d’édition).
- Type : particulier ou entreprise ; fidélité : standard, silver, gold.
- Suppression bloquée si historique de réservations.
- L’historique affiche séjours, montant dépensé, annulations et dernière visite.

### 5.10 Règles du copilote

- **Occupation prévue** : occupation réelle + pickup décroissant + bonus week-end, plafonnée à 100 %.
- **Tarif conseillé** : tarif de base × (saison + week-end + note + occupation + positionnement local), arrondi à 5 TND, borné à 50 TND minimum.
- **Risque d’annulation** : score 0–100 basé sur statut, canal, ratio payé, délai avant arrivée, annulations passées du client.
- **Prévision de revenus 30 j** : séjours confirmés + 55 % des options.
- Les recommandations sont **déterministes et locales** ; aucune donnée personnelle n’est envoyée.

---

## 6. Matrice CRUD

| Entité | Create | Read | Update | Delete | Actions métier |
| --- | --- | --- | --- | --- | --- |
| Réservation | ✅ `/reservations/new` | ✅ liste + détail | ✅ `/reservations/[id]/edit` | ❌ (annulation) | confirmer, check-in/out, no-show, annuler, payer, facturer |
| Hôtel | ✅ `/hotels/new` | ✅ liste + détail | ✅ fiche (sheet) | ✅ si non référencé | archiver/réactiver, tarif conseillé |
| Client | ✅ `/clients/new` | ✅ liste + détail | ✅ fiche (sheet) | ✅ si sans réservation | consulter l’historique |
| Agence | ✅ `/agencies/new` | ✅ liste + détail | ✅ fiche (sheet) | ✅ si non référencée | activer, suspendre, remettre en attente |
| Paiement | ✅ via réservation/facture | ✅ finance + détail | ❌ (immuable) | ❌ | rembourser via annulation |
| Facture | ✅ depuis réservation | ✅ finance + facture | ✅ statut | ❌ (annulation) | marquer payée, imprimer |

---

## 7. Écrans et routes

| Route | Type | Contenu |
| --- | --- | --- |
| `/` | statique | Tableau de bord |
| `/reservations` | statique + `?status=` | Liste, filtres, recherche |
| `/reservations/new` | statique | Formulaire de création |
| `/reservations/[id]` | dynamique | Détail, actions, paiements, facture |
| `/reservations/[id]/edit` | dynamique | Édition |
| `/hotels` | statique | Liste, filtres ville/statut |
| `/hotels/new` | statique | Création |
| `/hotels/[id]` | dynamique | Fiche, disponibilité, prévision, tarif |
| `/clients` | statique | Liste, recherche, filtres |
| `/clients/new` | statique | Création |
| `/clients/[id]` | dynamique | Fiche + historique |
| `/agencies` | statique | Liste partenaires |
| `/agencies/new` | statique | Création |
| `/agencies/[id]` | dynamique | Fiche, statut, volumes |
| `/finance` | statique + `?tab=` | Paiements / factures |
| `/finance/invoices/[id]` | dynamique | Facture imprimable |
| `/assistant` | statique | Copilote, prévisions, tarifs, risques |
| `/settings` | statique | Profil, PWA, données, roadmap |
| `/offline` | statique | Écran hors ligne complet (plein écran) + réessai |
| `/manifest.webmanifest` | statique | Manifeste PWA |
| `/sw.js` | public | Service worker |

### Navigation

- **Mobile (< 1024 px)** : header compact, barre inférieure 5 entrées (Accueil, Réservations, Hôtels, Clients, Plus), feuille « Plus » pour Agences, Finances, Copilote, Réglages, FAB contextuel.
- **Desktop (≥ 1024 px)** : sidebar 264 px avec sections Pilotage / Business, carte Copilote, profil.
- Les routes de détail utilisent un `BackHeader` et non la navigation principale.

---

## 8. Design system

### 8.1 Principes

1. **Mobile-first** : toutes les actions critiques tiennent dans le pouce ; cibles ≥ 36 px.
2. **Densité maîtrisée** : cartes, chiffres tabulaires, peu de chrome.
3. **Cohérence** : un seul kit (`src/components/ui.tsx`) et une seule bibliothèque d’icônes SVG.
4. **Feedback immédiat** : toasts, transitions, skeletons, dialogues de confirmation.
5. **Accessibilité** : contrastes, labels, `aria-current`, focus visible, navigation clavier des feuilles (Échap).

### 8.2 Jetons

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `brand-700` | `#0a6659` | action primaire, accents |
| `brand-50` | teinte très claire | fonds sélectionnés |
| `sun` | `#f2a93b` | accent, highlights |
| `coral` | rouge corail | dangers, annulations |
| `canvas` | `#f4f6f2` | fond applicatif |
| `ink` / `ink-soft` / `muted` | échelle texte | hiérarchie |
| `line` | bordure douce | cartes et séparateurs |

Rayons : cartes `20 px`, champs `12 px`, boutons `12–16 px`, feuilles `28 px`.
Typographie : Geist Sans (UI) + Geist Mono (références), chiffres tabulaires pour les montants.

### 8.3 Composants clés

`Badge`, `Card`, `PageHeader`, `BackHeader`, `Stat`, `Progress`, `Avatar`, `EmptyState`, `Skeleton`, `Sheet`, `ConfirmDialog`, `Field`, `Input`, `Textarea`, `Select`, `SearchInput`, `Switch`, `FilterChips`, `Tabs`, `Money`, `InfoRow`, toasts.
Icônes : `src/components/icons.tsx` (SVG inline, ~50 pictogrammes, `currentColor`).

---

## 9. Architecture PWA et hors ligne

### 9.1 Manifeste

- `display: standalone`, `start_url: /?source=pwa`, `scope: /`.
- Icônes 192/512 + maskable, thème `#0a6659`.
- Raccourcis : nouvelle réservation, hôtels, copilote.
- Installable sur Android/desktop via `beforeinstallprompt`, instructions dédiées iOS.

### 9.2 Service worker (`public/sw.js`)

| Ressource | Stratégie |
| --- | --- |
| Navigations HTML | Network-first, cache du shell, redirection vers `/offline` puis repli `/` |
| `/_next/static/*` | Stale-while-revalidate |
| Payloads RSC (`_rsc`) | Network-first + cache runtime |
| Images / polices | Stale-while-revalidate |
| Autres GET same-origin | Network-first + cache runtime |
| `/api/*` | Non intercepté (réseau uniquement, jamais mis en cache) |

- Précache : documents `/` et `/offline`, manifeste, icônes. Le HTML de chaque document est analysé pour précacher les chunks `/_next/static/` référencés (JS, CSS, polices), afin que l’écran hors ligne soit stylé et hydraté même sans visite préalable.
- Versionnement `voyapro-v3` et purge des anciens caches à l’activation.
- Le SW est **enregistré au démarrage** de l’application (composant `PwaRuntime`) et **uniquement en production** pour ne pas gêner le HMR.
- Mise à jour : détection `waiting`, bouton « Appliquer la mise à jour » (`SKIP_WAITING`).
- Les requêtes cross-origin, les internes Next et les routes `/api/*` ne sont pas interceptées.

### 9.3 Données locales

- Clé : `voyapro.db.v1` (`localStorage`).
- Store réactif : `useSyncExternalStore`, snapshot serveur = jeu de démonstration, hydratation au montage (`Bootstrap`).
- Écritures : copie immuable → persistance → notification des abonnés.
- Synchronisation inter-onglets via l’événement `storage`.
- **Outbox** : chaque écriture est journalisée (`create/update/delete`, entité, libellé, horodatage, `synced`). En ligne, l’opération est marquée synchronisée ; hors ligne, elle reste en attente et est vidée au retour du réseau.
- Mode hors ligne : bannière globale avec lien « Détails », indicateur de synchronisation, PWA panel (réseau, affichage, service worker, cache, journal).
- **Backend optionnel** : le panneau Réglages vérifie `/api/health`, envoie le snapshot local vers MongoDB (`PUT /api/sync`) ou restaure le dernier snapshot serveur (`GET /api/bootstrap` → `replaceDatabase`). Aucun échange automatique : le local reste la source par défaut.
- **Écran hors ligne** (`/offline`, hors AppShell) : plein écran immersif avec état réseau temps réel, instantané des données locales (séjours, hôtels, clients, agences, factures, reste à encaisser), accès rapides, fonctions disponibles hors ligne, file de synchronisation et note de confidentialité. Il se met à jour au retour de la connexion et propose « Réessayer » ou « Reprendre le pilotage ». Une navigation profonde non cachée est redirigée vers cet écran pour conserver le mode plein écran.
- Limites assumées : quota `localStorage` (~5 Mo), pas de chiffrement, pas de résolution de conflits multi-appareils.

### 9.4 Test hors ligne

```bash
npm run build
npm start
# Ouvrir http://localhost:3000, naviguer sur 2–3 pages
# DevTools → Application → Service workers → Offline
# Recharger, créer une réservation, vérifier l’outbox
# Ouvrir une route non visitée → écran hors ligne complet
# Revenir en ligne → le journal passe à « synchronisé »
```

---

## 10. Architecture code

```text
src/
  app/                 routes App Router (pages + metadata)
    api/               route handlers backend
      health/          ping MongoDB + compteurs
      bootstrap/       snapshot complet + auto-seed
      sync/            remplacement du snapshot
      seed/            réinitialisation démo
      [collection]/    CRUD générique validé
  components/          shell, UI kit, icônes, PWA, panneau backend
  features/
    dashboard.tsx
    bookings/          liste, formulaire, détail, carte
    hotels/            liste, formulaire, détail
    clients/           liste, formulaire, détail
    agencies/          liste, formulaire, détail
    finance/           paiements, factures, feuille d’encaissement
    assistant/         copilote + prévisions
    settings/          réglages, PWA, backend
  lib/
    types.ts           modèle de domaine
    config.ts          marque, société, stockage, persona
    format.ts          dates, montants, pourcentages, helpers
    domain.ts          tarifs, TVA, disponibilité, transitions, KPI, factures
    seed.ts            jeu de données de démonstration
    store.ts           store local, CRUD, actions métier, outbox
    ai.ts              heuristiques et assistant
    api.ts             client HTTP du backend
    server/
      mongo.ts         client MongoDB singleton (dev + prod)
      collections.ts   allowlist des collections
      schemas.ts       schémas Zod entités + snapshot
      repository.ts    index, seed, lecture, sync, CRUD
      http.ts          réponses JSON no-store
public/
  sw.js
  icons/
scripts/
  generate-icons.mjs
  prepare-standalone.mjs
docs/
  BLUEPRINT.md
Dockerfile             image Next.js standalone multi-étapes
docker-compose.yml     app + MongoDB 7 + Mongo Express
.env.example           variables locales / Docker
```

### Flux d’une action

```text
UI (client component)
  → fonction du store (createBooking, recordPayment, …)
    → validation domaine (disponibilité, transitions, montants)
      → clone de la base + mutation
        → log outbox + persistance + emit
          → re-render via useSyncExternalStore
            → toast de succès/erreur
```

### Backend MongoDB (implémenté)

Le backend vit dans les route handlers Next.js (`src/app/api`) et utilise le driver officiel `mongodb` — pas de Prisma ni de serveur séparé. Les données Mongo sont normalisées par collection (`clients`, `agencies`, `hotels`, `bookings`, `payments`, `invoices`, `outbox`) et validées par Zod avant écriture.

| Route | Rôle |
| --- | --- |
| `GET /api/health` | Ping + compteurs ; `503` si Mongo est indisponible |
| `GET /api/bootstrap` | Snapshot complet ; seed automatique au démarrage et à l’appel si base vide et `AUTO_SEED !== "false"` |
| `PUT /api/sync` | Remplace le snapshot serveur — corps `{ database }` |
| `POST /api/seed` | Réinitialise la démo ; token optionnel `x-seed-token` / Bearer |
| `GET / POST /api/{collection}` | Liste / création |
| `GET / PATCH / DELETE /api/{collection}/{id}` | Lecture / patch / suppression |

Points structurants :

- **Index** : e-mail client, référence de réservation et numéro de facture uniques ; index secondaires sur statuts, dates et clés étrangères.
- **Sync snapshot** : upsert par `_id` puis purge des identifiants absents. MongoDB standalone ne supporte pas les transactions multi-documents ; la synchronisation n’est donc pas atomique globalement.
- **Conflits** : last-write-wins explicite depuis **Réglages → Backend & synchronisation**. Le local reste la source par défaut.
- **Docker** : `Dockerfile` multi-étapes (`output: "standalone"`), `docker-compose.yml` avec `mongo:7.0`, healthchecks, volume `mongo_data` et Mongo Express.
- **Service worker** : `/api/*` est exclu du cache et du routage hors ligne.
- **Sécurité** : pas encore d’auth, de rôles ni de multi-tenant ; le seed peut être protégé par `SEED_TOKEN`, mais l’API de sync ne l’est pas.

### Migration progressive restante

1. Brancher `store.ts` sur des endpoints métier (`/api/bookings`, `/api/payments`…) et conserver `domain.ts` comme autorité serveur + feedback client.
2. Cache optimiste (TanStack Query/SWR) et invalidation par entité.
3. Replica set MongoDB + transactions, versionnement optimiste et résolution de conflits.
4. Auth : sessions httpOnly, rôles `admin`, `operations`, `finance`, `partnerships`.
5. File offline IndexedDB + Background Sync.
6. Facturation légale : PDF serveur, numérotation transactionnelle, mentions légales et TVA paramétrables.

---

## 11. Modules d’intelligence

### 11.1 Actifs (locaux, déterministes)

| Module | Entrée | Sortie | Action associée |
| --- | --- | --- | --- |
| Assistant à intentions | Question libre | Réponse + puces + suggestions | Navigation vers l’écran concerné |
| Prévision d’occupation | Base + horizon | Série quotidienne (réel, projeté) | Graphiques dashboard/hôtel |
| Conseil tarifaire | Hôtel + marché local | Prix recommandé, fourchette, confiance, facteurs | Application du tarif hôtel |
| Risque d’annulation | Réservation + historique client | Score, niveau, facteurs | Liste priorisée |
| Prévision de revenus | Séjours 30 j | Confirmé, attendu, total | Dashboard + copilote |
| Signaux business | Base | Factures en retard, capacité tendue, options, agences suspendues | Deep links |

### 11.2 Contrats prêts pour un vrai modèle

- `assistantAnswer(db, question) → { text, bullets, chips }`
- `occupancyForecast(db, hotelId?, days) → OccupancyPoint[]`
- `recommendPrice(db, hotelId) → PriceAdvice | null`
- `cancellationRisk(db, booking) → RiskAssessment`
- `revenueForecast(db) → { next30, confirmed, expected }`
- `businessInsights(db) → Insight[]`

### 11.3 Roadmap IA

1. **LLM conversationnel** via route serveur (`/api/assistant`) : prompt système + JSON du contexte agrégé (jamais les données brutes de tous les clients), garde-fous, citations des chiffres.
2. **Prévision statistique** : lissage exponentiel / Prophet sur l’historique, backtesting, intervalle de confiance.
3. **Tarification contrainte** : élasticité prix/demande, plancher/plafond par hôtel, validation humaine.
4. **Scoring de recouvrement** : probabilité de paiement, Priorisation des relances.
5. **OCR** : extraction de factures fournisseurs, rapprochement bancaire.
6. **Recommandation B2B** : segmentation agences, upsell, détection de dépendance.

---

## 12. Sécurité, vie privée, conformité

- **Mode local par défaut** : aucune donnée ne quitte le navigateur tant que l’utilisateur n’a pas cliqué sur « Envoyer vers MongoDB ». Pas de cookies analytiques, pas de télémétrie.
- **Backend optionnel** : un snapshot complet est stocké dans MongoDB après action explicite ; l’API n’a ni auth ni chiffrement applicatif à ce stade.
- Export JSON explicite, synchronisation et réinitialisation protégées par confirmation.
- Aucune authentification dans le MVP : à ne pas exposer en production tel quel.
- En-têtes de sécurité configurés dans `next.config.ts` (nosniff, frame-options, referrer-policy, permissions-policy).
- Les données de démonstration sont fictives (noms, e-mails, téléphones).
- Avant production : chiffrement au repos, RGPD (base légale, durée de conservation, droit d’accès/suppression), journal d’audit serveur, sauvegardes.

---

## 13. Tests et scénario de démonstration

### 13.1 Vérifications automatiques

```bash
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (react-hooks, next)
npm run build       # build production + types de routes
docker compose config --quiet   # validation Compose
```

Smoke test backend (Mongo démarré) :

```bash
docker compose up -d mongo
npm run dev
curl http://localhost:3000/api/health
curl http://localhost:3000/api/bootstrap   # vérifie le seed auto au démarrage
curl http://localhost:3000/api/clients
```

### 13.2 Scénario manuel (10 minutes)

1. **Accueil** : vérifier KPI, occupation, prévision 7 j, signaux.
2. **Créer une réservation** : client existant, hôtel, 2 nuits, 1 chambre → option `pending`.
3. **Disponibilité** : tenter de dépasser la capacité → erreur explicite.
4. **Encaisser** un acompte 30 % → paiement visible dans Finances, solde mis à jour.
5. **Payer le solde** → la réservation passe automatiquement `confirmed`.
6. **Facturer** depuis le détail → facture `VPY-…` ; ouvrir, imprimer.
7. **Marquer la facture payée** → paiement par virement, statut `paid`.
8. **Annuler** un séjour prévu dans 36 h → remboursement 50 %, facture annulée, chambre libérée.
9. **Agence** : créer une agence sans contrat → activation refusée ; renseigner le contrat → activation OK ; suspendre → absente du formulaire de réservation.
10. **Hôtel** : appliquer le tarif conseillé depuis le copilote → tarif mis à jour, réservations existantes inchangées.
11. **Copilote** : demander « chiffre d’affaires du mois », « factures impayées », « risque d’annulation ».
12. **PWA** : build + start, passer hors ligne, naviguer, créer une action, vérifier l’outbox, revenir en ligne.
13. **Réglages** : export JSON, réinitialisation de la démo.
14. **Backend** : démarrer Mongo, vérifier « Connecté », envoyer le snapshot, modifier une donnée locale, restaurer depuis MongoDB et vérifier le retour à la version serveur.

### 13.3 Cas limites couverts

- Chevauchement de dates et capacité insuffisante.
- Dates inversées / séjour de 0 nuit.
- Surpaiement et paiement nul.
- Double facturation.
- Transition de statut interdite.
- Suppression d’entité référencée.
- Réduction de capacité avec séjours en cours.
- Agence sans contrat.
- Client en doublon d’e-mail.

---

## 14. Feuille de route

| Horizon | Livrables |
| --- | --- |
| **MVP (fait)** | CRUD complet, règles métier, PWA offline, copilote local, facture imprimable, design mobile-first |
| **v0.2 (fait)** | Backend Next.js + MongoDB, Docker Compose, seed, validation Zod, index, sync snapshot explicite |
| **v0.3** | Auth et rôles, endpoints métier, cache optimiste, replica set + transactions, PDF serveur, IndexedDB, tests Vitest/Playwright |
| **v1.0** | Multi-tenant, LLM serveur, prévisions statistiques, relances, notifications, audit, SLA, observabilité |

---

## 15. Décisions techniques (ADR courts)

1. **Next.js App Router + TypeScript strict** — routes colocalisées, metadata, typed routes.
2. **Tailwind v4 via Turbopack** — tokens CSS, itération rapide, zéro runtime CSS-in-JS.
3. **Pas de bibliothèque de composants externe** — contrôle total du design, bundle léger, cohérence mobile.
4. **localStorage + store maison** — source locale par défaut, utilisable sans backend ; un snapshot MongoDB optionnel peut être poussé/restauré explicitement.
5. **Service worker écrit à la main** — stratégies explicites, pas de dépendance de build, facile à auditer.
6. **IA locale heuristique** — démontre les parcours et les contrats d’interface sans clé API ni fuite de données.
7. **Français + TND + fr-FR** — contexte tunisien, formats centralisés dans `format.ts`.
8. **MongoDB + driver officiel** — collections proches du modèle, flexible pour les évolutions, pas de couche ORM lourde ; Zod assure la validation.
9. **Docker Compose (app + Mongo + Mongo Express)** — environnement reproductible, healthchecks, volume persistant ; l’image app utilise `output: "standalone"`.
10. **Route handlers Next.js** — un seul déploiement, pas de second serveur ; migration possible vers un service dédié si l’échelle l’exige.

---

## 16. Annexes

### 16.1 Statuts et libellés

| Réservation | Libellé | Ton |
| --- | --- | --- |
| `pending` | Option | warning |
| `confirmed` | Confirmée | success |
| `checked_in` | En cours | info |
| `checked_out` | Terminée | neutral |
| `cancelled` | Annulée | danger |
| `no_show` | No-show | danger |

| Facture | Libellé |
| --- | --- |
| `draft` | Brouillon |
| `sent` | Envoyée |
| `paid` | Payée |
| `overdue` | En retard |
| `cancelled` | Annulée |

### 16.2 Numérotation

- Réservation : `VPY-<année>-<séquence>` (séquence ≥ 1001).
- Facture : `VPY-<année>-<séquence>` (séquence ≥ 1, par année).
- Paiement : `PAY-<4 derniers de la réservation>-<index>`.
- Remboursement : `REF-<4 derniers de la réservation>`.

### 16.3 Variables et points d’entrée

- `src/lib/config.ts` : marque, société, persona, clé de stockage, version de base.
- `src/lib/domain.ts` : `VAT_RATE`, politique d’annulation, transitions.
- `src/lib/seed.ts` : données de démonstration relatives à la date du jour.
- `src/lib/server/mongo.ts` : URI et base MongoDB (`MONGODB_URI`, `MONGODB_DB`).
- `src/lib/server/repository.ts` : auto-seed au démarrage (`AUTO_SEED`), index, snapshot et CRUD.
- `public/sw.js` : version du cache.
- `scripts/prepare-standalone.mjs` : copie `public/` et `.next/static/` dans le dossier standalone pour `npm start`.
- `src/app/manifest.ts` : métadonnées d’installation.
- `docker-compose.yml` / `.env.example` : identifiants root Mongo, Mongo Express, ports et seed.

---

*Ce blueprint est la référence fonctionnelle du dépôt. Toute évolution doit mettre à jour les règles métier, la matrice CRUD et les contrats d’IA concernés.*
