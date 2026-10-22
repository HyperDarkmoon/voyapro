# VoyaPro

**Le pilotage de vos voyages** — une PWA mobile-first pour gérer réservations, hôtels, clients, agences B2B, paiements et factures, avec un copilote d’analyse local et un mode hors ligne complet.

> Démonstration fonctionnelle : données fictives stockées dans le navigateur, aucun backend nécessaire.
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
| **Réglages** | Installation PWA, état du service worker, stockage, export JSON, réinitialisation |

---

## Stack

- **Next.js 16.4** (App Router, Turbopack, typed routes)
- **React 19.3** + **TypeScript strict**
- **Tailwind CSS v4** (tokens CSS, utilitaires maison)
- **PWA** : manifeste, service worker écrit à la main, écran hors ligne complet
- **Données** : `localStorage` + store réactif via `useSyncExternalStore`
- **IA** : heuristiques locales (aucune clé API, aucune donnée envoyée)
- **Devise / langue** : TND, `fr-FR`, interface française

---

## Démarrage

```bash
npm install
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

### Scripts

```bash
npm run dev        # serveur de développement
npm run build      # build production
npm start          # serveur production (requis pour tester le SW)
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm run icons      # régénère les icônes PWA (public/icons + src/app/icon.png)
```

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

Réinitialisation : **Réglages → Réinitialiser la démo** (confirmation demandée). Export : **Exporter en JSON**.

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
    reservations/      liste, création, détail, édition
    hotels/            liste, création, détail
    clients/           liste, création, détail
    agencies/          liste, création, détail
    finance/           paiements, factures, facture imprimable
    assistant/         copilote
    settings/          réglages
    offline/           écran hors ligne complet (plein écran)
  components/          shell, UI kit, icônes, PWA
  features/            vues métier par domaine
  lib/
    types.ts           modèle
    domain.ts          tarification, disponibilité, transitions, KPI
    store.ts           CRUD, actions métier, persistance, outbox
    seed.ts            données de démonstration
    ai.ts              prévisions, tarif, risques, assistant
public/
  sw.js                service worker
  icons/               icônes PWA générées
docs/
  BLUEPRINT.md         référence fonctionnelle et technique
```

### Store local

```text
UI → action métier → validation → mutation immuable
   → journal outbox → localStorage → notification des abonnés → re-render
```

Les fonctions du store renvoient `Result<T>` (`{ ok: true, data }` ou `{ ok: false, error }`), ce qui permet de remplacer la couche locale par une API sans réécrire les vues.

---

## PWA

- Manifeste : nom, icônes 192/512 + maskable, `standalone`, raccourcis.
- Service worker : network-first pour les navigations et RSC, stale-while-revalidate pour les assets, précache du shell, de `/offline` et des chunks nécessaires à leur hydratation.
- Écran hors ligne plein écran : état de la connexion, instantané des données locales, accès rapides, fonctions disponibles, file de synchronisation et rappel de confidentialité. Un lien « Détails » y mène depuis le bandeau hors ligne.
- Bandeau hors ligne, indicateur de synchronisation, panneau PWA dans les réglages, mise à jour applicative.
- Le SW n’est enregistré qu’en production.

---

## Limites connues

- Données locales non chiffrées, limitées au navigateur et à l’appareil (pas de synchronisation multi-appareils).
- Pas d’authentification ni de rôles : démonstration uniquement.
- L’IA est heuristique et volontairement simple ; les contrats sont prêts pour un LLM ou un moteur statistique côté serveur.
- `localStorage` (~5 Mo) convient à la démo, pas à une production multi-utilisateurs.

---

## Prochaines étapes

1. Backend Prisma/PostgreSQL + API route handlers, auth et rôles.
2. PDF serveur et numérotation transactionnelle.
3. IndexedDB + Background Sync pour un offline robuste.
4. LLM serveur avec garde-fous et citations.
5. Tests Vitest + Playwright, CI GitHub Actions.

---

## Licence

Projet privé de démonstration. Tous droits réservés.
