# VoyaPro

**Le pilotage de vos voyages** — une PWA mobile-first pour gérer réservations, hôtels, clients, agences B2B, paiements et factures, avec un copilote d’analyse local et un mode hors ligne complet.

> Démonstration **local-first** : les données vivent dans le navigateur et l’application reste utilisable hors ligne. Un backend Next.js + MongoDB est fourni pour la persistance et la synchronisation explicite, sans dépendance obligatoire au serveur.
>
> Blueprint complet : [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md)

---

## Aperçu

| Module | Ce que vous pouvez faire |
| --- | --- |
| **Accueil** | Suivre le CA du mois, l’occupation, les arrivées/départs, les impayés et les signaux prioritaires |
| **Réservations** | Créer, modifier, confirmer, check-in/out, annuler avec remboursement, encaisser, facturer |
| **Hôtels** | Gérer le catalogue, les tarifs, la capacité, les disponibilités et les prévisions |
| **Clients** | Fiches, coordonnées, fidélité, agence, historique de séjours et dépenses |
| **Agences B2B** | Contrats, commissions, activation/suspension, volumes et portefeuille |
| **Finances** | Paiements, soldes, statuts de factures, facture imprimable, relances visuelles |
| **Copilote** | Chat local, prévisions 7/30 jours, conseil tarifaire applicable, risques d’annulation |
| **Réglages** | Installation PWA, état du service worker, stockage, export JSON, backend MongoDB, réinitialisation |

---

## Stack

- **Next.js 16.4** (App Router, Turbopack, typed routes)
- **React 19.3** + **TypeScript strict**
- **Tailwind CSS v4** (tokens CSS, utilitaires maison)
- **PWA** : manifeste, service worker écrit à la main, écran hors ligne complet
- **Données** : `localStorage` + store réactif via `useSyncExternalStore`
- **Backend** : route handlers Next.js + **MongoDB 7** (driver officiel `mongodb`, validation Zod)
- **Infra** : Docker Compose (app, MongoDB, Mongo Express), image Next.js `standalone`
- **IA** : heuristiques locales (aucune clé API, aucune donnée envoyée)
- **Devise / langue** : TND, `fr-FR`, interface française

---

## Démarrage

### Application seule (mode local-first)

```bash
npm install
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000). L’application fonctionne sans backend ; le panneau **Réglages → Backend & synchronisation** indique simplement que MongoDB est hors ligne.

### Application + MongoDB en local

```bash
docker compose up -d mongo mongo-express
npm run dev
```

Les valeurs par défaut de l’application ciblent `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` avec la base `voyapro`. Pour personnaliser les identifiants, copier `.env.example` vers `.env` (fichier ignoré par Git) puis adapter les variables.

- MongoDB : `localhost:27017`
- Mongo Express : [http://localhost:8081](http://localhost:8081) — `admin` / `voyapro_admin`

### Stack complète Docker

```bash
docker compose up --build -d
```

- Application : [http://localhost:3000](http://localhost:3000)
- Mongo Express : [http://localhost:8081](http://localhost:8081)
- Logs : `docker compose logs -f app`
- Port `3000` occupé : changer `APP_PORT` dans `.env` (ex. `3001`) puis relancer Compose
- Arrêt : `docker compose down` (le volume `mongo_data` est conservé)
- Remise à zéro destructive : `docker compose down -v`

L’image de production utilise `output: "standalone"` et un build multi-étapes. Le service `app` attend que MongoDB soit `healthy`. Le premier `GET /api/bootstrap` (bouton « Restaurer » ou `curl`) crée le jeu de démonstration si la base est vide.

### Scripts

```bash
npm run dev        # serveur de développement
npm run build      # build production
npm start          # serveur standalone après build (requis pour tester le SW)
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm run icons      # régénère les icônes PWA (public/icons + src/app/icon.png)
```

`npm run build` exécute aussi `postbuild` pour copier `public/` et les assets dans `.next/standalone`. `npm start` sert ce bundle et lit la variable `PORT` (défaut `3000`).

---

## Tester le mode hors ligne

Le service worker est **désactivé en développement** pour ne pas perturber le HMR.

```bash
npm run build
npm start
```

1. Ouvrir `http://localhost:3000` et naviguer sur quelques pages.
2. DevTools → **Application → Service workers** → cocher **Offline**.
3. Recharger : l’application reste utilisable, les écritures sont mises en file.
4. Ouvrir une page jamais visitée ou `/offline` : l’écran hors ligne complet s’affiche (état réseau, données locales, accès rapides, file de synchronisation). Ses assets sont précachés avec le shell.
5. Revenir en ligne : le journal de synchronisation passe les opérations à « synchronisé ».

L’installation se fait via le menu du navigateur (ou Partager → « Sur l’écran d’accueil » sur iOS).

---

## Données de démonstration

Au premier lancement, la base locale est remplie avec :

- 7 hôtels (Tunis, Sousse, Hammamet, Djerba…)
- 5 agences partenaires (actives, en attente, suspendue)
- 12 clients (particuliers et entreprises)
- 18 réservations réparties autour de la date du jour
- Paiements et factures cohérents (payés, envoyés, en retard)

Réinitialisation : **Réglages → Réinitialiser la démo** (confirmation demandée). Export : **Exporter en JSON**. Côté serveur, `GET /api/bootstrap` amorce MongoDB avec le même jeu si la base est vide ; **Réglages → Backend & synchronisation** permet ensuite d’envoyer ou de restaurer le snapshot.

---

## Règles métier en bref

- TVA **10 %**, tarif figé à la réservation, montants en TND.
- Disponibilité calculée nuit par nuit ; les options bloquent les chambres.
- Cycle : option → confirmée → en cours → terminée, avec annulation/no-show contrôlés.
- Remboursement d’annulation : **100 %** à plus de 48 h, **50 %** entre 24 h et 48 h, **0 %** ensuite.
- Paiement plafonné au solde ; un paiement intégral confirme une option.
- Une facture active maximum par réservation ; numérotation `VPY-YYYY-NNNN`, échéance J+15.
- Agence activable uniquement avec un contrat ; suspension = plus de nouvelles réservations.
- Suppressions protégées si l’entité est référencée (archiver/suspendre à la place).

Détail exhaustif, ERD et matrice CRUD : [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md).

---

## Architecture

```text
src/
  app/                 routes App Router
    api/               backend : health, bootstrap, sync, seed, CRUD
    reservations/      liste, création, détail, édition
    hotels/            liste, création, détail
    clients/           liste, création, détail
    agencies/          liste, création, détail
    finance/           paiements, factures, facture imprimable
    assistant/         copilote
    settings/          réglages
    offline/           écran hors ligne complet (plein écran)
  components/          shell, UI kit, icônes, PWA, panneau backend
  features/            vues métier par domaine
  lib/
    types.ts           modèle
    domain.ts          tarification, disponibilité, transitions, KPI
    store.ts           CRUD, actions métier, persistance, outbox
    seed.ts            données de démonstration
    ai.ts              prévisions, tarif, risques, assistant
    api.ts             client HTTP du backend
    server/
      mongo.ts         connexion MongoDB mise en cache
      schemas.ts       validation Zod des entités et snapshots
      repository.ts    lecture/écriture, index, seed, sync
      http.ts          réponses JSON no-store
public/
  sw.js                service worker
  icons/               icônes PWA générées
scripts/
  generate-icons.mjs   génération des icônes
  prepare-standalone.mjs  assets pour `npm start`
docs/
  BLUEPRINT.md         référence fonctionnelle et technique
Dockerfile             image Next.js standalone
docker-compose.yml     app + MongoDB + Mongo Express
.env.example           variables locales / Docker
```

### Store local

```text
UI → action métier → validation → mutation immuable
   → journal outbox → localStorage → notification des abonnés → re-render
```

Les fonctions du store renvoient `Result<T>` (`{ ok: true, data }` ou `{ ok: false, error }`), ce qui permet de remplacer la couche locale par une API sans réécrire les vues.

---

## Backend MongoDB

Le backend est intégré à Next.js sous forme de **route handlers** : pas de second serveur à déployer. Le driver officiel `mongodb` gère les collections, Zod valide les entités et les snapshots, et des index assurent l’intégrité (e-mails clients, références de réservation, numéros de facture, clés étrangères).

```text
Navigateur (source locale)                 Serveur Next.js
┌─────────────────────────┐   PUT /api/sync   ┌──────────────────┐
│ localStorage            │ ────────────────▶ │ MongoDB          │
│ store + règles métier   │ ◀──────────────── │ collections      │
└─────────────────────────┘ GET /api/bootstrap└──────────────────┘
        │
        └── Réglages → Backend & synchronisation
```

La synchronisation est **explicite et volontaire** : « Envoyer » remplace le snapshot MongoDB par la base locale, « Restaurer » remplace la base locale par le dernier snapshot MongoDB. Aucun échange automatique, aucune migration silencieuse.

### Collections

`clients`, `agencies`, `hotels`, `bookings`, `payments`, `invoices`, `outbox` — base `voyapro`.

### API

| Méthode | Route | Rôle |
| --- | --- | --- |
| `GET` | `/api/health` | Ping MongoDB + compteurs par collection (503 si indisponible) |
| `GET` | `/api/bootstrap` | Snapshot complet ; auto-seed si toutes les collections sont vides |
| `PUT` | `/api/sync` | Remplace le snapshot serveur — corps `{ "database": { ... } }` |
| `POST` | `/api/seed` | Réinitialise le jeu de démonstration (token optionnel) |
| `GET` / `POST` | `/api/{collection}` | Liste / création |
| `GET` / `PATCH` / `DELETE` | `/api/{collection}/{id}` | Lecture / mise à jour partielle / suppression |

Exemples :

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/bootstrap > snapshot.json
curl -X POST http://localhost:3000/api/seed \
  -H "x-seed-token: $SEED_TOKEN"
```

`AUTO_SEED=false` désactive l’amorçage automatique. Si `SEED_TOKEN` est défini, `POST /api/seed` exige `x-seed-token` ou un `Authorization: Bearer`.

### Variables d’environnement

| Variable | Défaut | Usage |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` | Connexion côté hôte / app |
| `MONGODB_DB` | `voyapro` | Nom de la base |
| `AUTO_SEED` | `true` | Seed automatique d’une base vide |
| `SEED_TOKEN` | vide | Protection optionnelle de `POST /api/seed` |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | `voyapro` / `voyapro_dev` | Identifiants root du conteneur |
| `MONGO_EXPRESS_USER` / `MONGO_EXPRESS_PASSWORD` | `admin` / `voyapro_admin` | Accès Mongo Express |
| `APP_PORT` / `MONGO_PORT` / `MONGO_EXPRESS_PORT` | `3000` / `27017` / `8081` | Ports publiés |

> ⚠️ Le backend n’a pas encore d’authentification ni de multi-tenant. Il est destiné au développement local et à une démonstration privée ; ne pas l’exposer publiquement sans reverse proxy, TLS, auth et sauvegardes. Pour une production réelle : replica set MongoDB, transactions, résolution de conflits et rôles.

---

## PWA

- Manifeste : nom, icônes 192/512 + maskable, `standalone`, raccourcis.
- Service worker : network-first pour les navigations et RSC, stale-while-revalidate pour les assets, précache du shell, de `/offline` et des chunks nécessaires à leur hydratation.
- Écran hors ligne plein écran : état de la connexion, instantané des données locales, accès rapides, fonctions disponibles, file de synchronisation et rappel de confidentialité. Un lien « Détails » y mène depuis le bandeau hors ligne.
- Bandeau hors ligne, indicateur de synchronisation, panneau PWA dans les réglages, mise à jour applicative.
- Le SW n’intercepte jamais `/api/*` : les appels backend restent réseau uniquement et ne polluent pas le cache hors ligne.
- Le SW n’est enregistré qu’en production.

---

## Limites connues

- Données locales non chiffrées, limitées au navigateur et à l’appareil.
- La synchronisation MongoDB est un **snapshot last-write-wins** explicite : pas encore de fusion fine, de résolution de conflits ni de sync automatique par entité.
- Pas d’authentification ni de rôles : backend et app sont à réserver à un usage local/privé.
- L’IA est heuristique et volontairement simple ; les contrats sont prêts pour un LLM ou un moteur statistique côté serveur.
- `localStorage` (~5 Mo) convient à la démo, pas à une production multi-utilisateurs.
- MongoDB standalone dans Compose (pas de transactions multi-documents) ; prévoir un replica set en production.

---

## Prochaines étapes

1. Auth, rôles et multi-tenant ; reverse proxy TLS et sauvegardes MongoDB.
2. Brancher les actions du store sur les endpoints métier (validation `domain.ts` côté serveur, cache optimiste, sync par entité).
3. Replica set MongoDB + transactions et stratégie de résolution de conflits.
4. PDF serveur et numérotation transactionnelle.
5. IndexedDB + Background Sync pour un offline robuste.
6. LLM serveur avec garde-fous et citations.
7. Tests Vitest + Playwright, smoke tests API, CI GitHub Actions.

---

## Licence

Projet privé de démonstration. Tous droits réservés.
