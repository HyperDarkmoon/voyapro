import Link from "next/link";
import type { ReactElement } from "react";
import { Logo } from "@/components/app-shell";
import { Icon, type IconName } from "@/components/icons";
import { Avatar, Badge, LinkButton, asRoute } from "@/components/ui";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

const STATS = [
  { value: "7", label: "modules opérationnels" },
  { value: "100 %", label: "utilisable hors ligne" },
  { value: "TND", label: "français · mobile-first" },
];

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "calendar",
    title: "Réservations",
    text: "Options, confirmations, check-in, annulations et tarifs calculés nuit par nuit.",
  },
  {
    icon: "building",
    title: "Hôtels & disponibilités",
    text: "Catalogue, capacité, tarifs publics et prévisions d’occupation par établissement.",
  },
  {
    icon: "users",
    title: "Clients & agences",
    text: "Fiches, fidélité, contrats partenaires, commissions et volumes B2B.",
  },
  {
    icon: "wallet",
    title: "Finances",
    text: "Paiements, soldes, factures numérotées et suivi visuel des impayés.",
  },
  {
    icon: "sparkles",
    title: "Copilote",
    text: "Revenus, occupation, risques et prix conseillé. Calcul local, Gemini en option.",
  },
  {
    icon: "wifi-off",
    title: "Hors ligne & PWA",
    text: "Installez l’app, travaillez sans réseau et synchronisez MongoDB quand vous voulez.",
  },
];

const STEPS = [
  {
    title: "Créez votre espace",
    text: "Créez votre compte en quelques secondes. Chaque donnée est rattachée à votre espace de travail.",
  },
  {
    title: "Importez ou saisissez vos données",
    text: "Partez de la démo, saisissez vos fiches ou restaurez un snapshot MongoDB existant.",
  },
  {
    title: "Pilotez au quotidien",
    text: "L’app reste utilisable hors ligne ; l’envoi vers le serveur reste explicite et sous votre contrôle.",
  },
];

const TRUST = [
  {
    icon: "database" as IconName,
    title: "Local d’abord",
    text: "Vos données vivent sur votre appareil. Le serveur n’est sollicité que lorsque vous synchronisez.",
  },
  {
    icon: "shield" as IconName,
    title: "Accès maîtrisé",
    text: "Sessions signées, rôles et espaces de travail : les API domaines ne sont jamais publiques.",
  },
  {
    icon: "sparkles" as IconName,
    title: "IA sans fuite",
    text: "Le copilote local fonctionne seul. Gemini, s’il est activé, ne reçoit que des agrégats.",
  },
];

const DESTINATIONS = [
  {
    id: "medina",
    tag: "Côte nord",
    title: "Médina & bleu cobalt",
    text: "Tunis, Sidi Bou Saïd, La Marsa. Séjours urbains et maisons d’hôtes.",
  },
  {
    id: "beach",
    tag: "Balnéaire",
    title: "Sable fin & lagons",
    text: "Djerba, Sousse, Hammamet. Resorts, thalasso et séjours familles.",
  },
  {
    id: "desert",
    tag: "Grand Sud",
    title: "Dunes & nuits étoilées",
    text: "Tozeur, Douz, Ksar Ghilane. Circuits 4×4 et camps dans le désert.",
  },
];

const MARQUEE = [
  "Médina de Tunis",
  "Sidi Bou Saïd",
  "Djerba",
  "Hammamet",
  "Sousse",
  "Tozeur",
  "Douz",
  "Ksar Ghilane",
  "Tabarka",
  "Mahdia",
];

function SceneMedina() {
  return (
    <svg viewBox="0 0 400 260" role="img" aria-label="Maisons blanches et bleues de Sidi Bou Saïd" className="h-full w-full">
      <defs>
        <linearGradient id="med-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde9c8" />
          <stop offset="55%" stopColor="#f7c98d" />
          <stop offset="100%" stopColor="#e9a06c" />
        </linearGradient>
        <linearGradient id="med-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2f8fa3" />
          <stop offset="100%" stopColor="#0d5b6b" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#med-sky)" />
      <circle cx="308" cy="62" r="26" fill="#fff3d6" opacity="0.9" />
      <rect y="150" width="400" height="110" fill="url(#med-sea)" />
      <g opacity="0.85" fill="#ffffff">
        <rect x="18" y="112" width="72" height="76" rx="3" />
        <rect x="96" y="96" width="58" height="92" rx="3" />
        <rect x="160" y="122" width="80" height="66" rx="3" />
        <rect x="246" y="104" width="64" height="84" rx="3" />
        <rect x="316" y="126" width="66" height="62" rx="3" />
      </g>
      <g fill="#1d4f8a">
        <rect x="34" y="140" width="18" height="30" rx="8" />
        <rect x="112" y="124" width="18" height="30" rx="8" />
        <rect x="184" y="146" width="20" height="30" rx="8" />
        <rect x="262" y="132" width="18" height="30" rx="8" />
        <rect x="334" y="150" width="18" height="30" rx="8" />
      </g>
      <g fill="#1d4f8a" opacity="0.9">
        <circle cx="86" cy="74" r="3" />
        <circle cx="92" cy="82" r="2.4" />
        <circle cx="78" cy="84" r="2.2" />
        <circle cx="300" cy="88" r="2.6" />
        <circle cx="292" cy="96" r="2" />
      </g>
      <path d="M0 196c46-10 78 6 118 2s72-16 114-10 92 18 168 6v66H0z" fill="#0b4c59" opacity="0.55" />
      <g fill="#fff" opacity="0.75">
        <path d="M60 176l16-14 16 14z" />
        <path d="M212 168l14-12 14 12z" />
      </g>
    </svg>
  );
}

function SceneBeach() {
  return (
    <svg viewBox="0 0 400 260" role="img" aria-label="Plage et lagon turquoise de Djerba" className="h-full w-full">
      <defs>
        <linearGradient id="bea-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dff4fb" />
          <stop offset="100%" stopColor="#a9dcf0" />
        </linearGradient>
        <linearGradient id="bea-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38c2c8" />
          <stop offset="50%" stopColor="#1aa6bb" />
          <stop offset="100%" stopColor="#0c7f9a" />
        </linearGradient>
        <linearGradient id="bea-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f7e6c4" />
          <stop offset="100%" stopColor="#e9cfa0" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#bea-sky)" />
      <circle cx="72" cy="52" r="22" fill="#fff6dd" opacity="0.9" />
      <rect y="118" width="400" height="90" fill="url(#bea-sea)" />
      <path d="M0 208c60-22 120 4 190-6s150 12 210-8v66H0z" fill="url(#bea-sand)" />
      <path d="M0 150c48 6 92-16 150-8s130 20 250 2" stroke="#ffffff" strokeWidth="4" opacity="0.35" fill="none" />
      <g fill="#0b5f57">
        <rect x="320" y="96" width="5" height="86" rx="2" />
        <path d="M322 100c-26-4-40-18-44-38 22 4 38 16 44 38z" />
        <path d="M322 100c26-4 40-18 44-38-22 4-38 16-44 38z" />
        <path d="M322 104c-16 2-30 12-36 26 18-2 30-12 36-26z" />
        <path d="M322 104c16 2 30 12 36 26-18-2-30-12-36-26z" />
      </g>
      <g>
        <path d="M96 196l44-8-4 10-40 8z" fill="#e2683f" />
        <path d="M116 146v42" stroke="#8b6a3f" strokeWidth="3" />
        <path d="M92 150q24-22 48 0z" fill="#ffffff" />
        <path d="M96 150q20-16 40 0" stroke="#e2683f" strokeWidth="4" fill="none" />
      </g>
      <g fill="#ffffff" opacity="0.55">
        <ellipse cx="220" cy="188" rx="26" ry="3" />
        <ellipse cx="268" cy="198" rx="18" ry="2.4" />
      </g>
    </svg>
  );
}

function SceneDesert() {
  return (
    <svg viewBox="0 0 400 260" role="img" aria-label="Dunes du Sahara au coucher du soleil" className="h-full w-full">
      <defs>
        <linearGradient id="des-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4b2b53" />
          <stop offset="48%" stopColor="#c9583f" />
          <stop offset="100%" stopColor="#f0a15c" />
        </linearGradient>
        <linearGradient id="des-dune1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3c079" />
          <stop offset="100%" stopColor="#d08a4c" />
        </linearGradient>
        <linearGradient id="des-dune2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c4763f" />
          <stop offset="100%" stopColor="#8f4a2c" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#des-sky)" />
      <circle cx="252" cy="96" r="30" fill="#ffd9a0" opacity="0.95" />
      <path d="M0 176c58-30 96-18 140 0s88 26 132 6 84-8 128 8v70H0z" fill="url(#des-dune1)" />
      <path d="M0 210c64-26 108-10 152 6s96 10 148-10 68-6 100 4v50H0z" fill="url(#des-dune2)" />
      <g fill="#5b3220" opacity="0.8">
        <path d="M138 186c4-14 10-22 18-28-2 12 0 20 4 28z" />
        <path d="M152 190c0-10 4-18 10-24 0 10 3 17 6 24z" />
      </g>
      <g fill="#fff3d6" opacity="0.9">
        <circle cx="70" cy="40" r="1.6" />
        <circle cx="112" cy="26" r="1.2" />
        <circle cx="330" cy="34" r="1.4" />
        <circle cx="356" cy="58" r="1" />
        <circle cx="38" cy="70" r="1" />
      </g>
    </svg>
  );
}

const SCENES: Record<string, () => ReactElement> = {
  medina: SceneMedina,
  beach: SceneBeach,
  desert: SceneDesert,
};

function DestinationCard({ item, index }: { item: (typeof DESTINATIONS)[number]; index: number }) {
  const Scene = SCENES[item.id];
  return (
    <article
      className="reveal group relative overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_50px_-40px_rgba(6,60,52,0.6)] transition duration-500 hover:-translate-y-1 hover:shadow-[0_30px_60px_-40px_rgba(6,60,52,0.55)]"
      style={{ animationDelay: `${index * 90}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <div className="h-full w-full transition duration-700 group-hover:scale-[1.06]">
          <Scene />
        </div>
        <span className="absolute top-2.5 left-2.5 rounded-full bg-white/85 px-2.5 py-1 text-[9.5px] font-semibold tracking-[0.1em] text-brand-800 uppercase backdrop-blur">
          {item.tag}
        </span>
      </div>
      <div className="p-3.5">
        <h3 className="text-[13px] font-semibold text-ink">{item.title}</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">{item.text}</p>
      </div>
    </article>
  );
}

function PreviewCard() {
  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <div className="pointer-events-none absolute -inset-6 rounded-[36px] bg-brand-900/10 blur-2xl" />
      <div className="float-chip pointer-events-none absolute -top-4 -left-3 z-10 hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold text-brand-800 shadow-lg ring-1 ring-line sm:flex">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Synchronisé
      </div>
      <div
        className="float-chip pointer-events-none absolute -right-3 -bottom-5 z-10 hidden items-center gap-1.5 rounded-full bg-brand-950 px-3 py-1.5 text-[10px] font-semibold text-white shadow-lg sm:flex"
        style={{ animationDelay: "1.4s" }}
      >
        <Icon name="wifi-off" size={12} className="text-sun" />
        Hors ligne prêt
      </div>
      <div className="relative overflow-hidden rounded-[26px] border border-white/70 bg-white/95 p-4 shadow-[0_30px_80px_-40px_rgba(6,60,52,0.55)] backdrop-blur">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Avatar name="Voya Pro" size="sm" />
            <div>
              <p className="text-[11px] font-semibold text-ink">Tableau de bord</p>
              <p className="text-[9px] text-muted">Aperçu · données de démonstration</p>
            </div>
          </div>
          <Badge tone="success" dot>
            À jour
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {[
            ["Chiffre d’affaires", "48 600 TND", "trending-up"],
            ["Occupation", "82 %", "building"],
            ["Séjours actifs", "36", "calendar"],
            ["Impayés", "4 250 TND", "wallet"],
          ].map(([label, value, icon]) => (
            <div key={label} className="rounded-xl bg-canvas px-3 py-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[8.5px] font-medium tracking-wide text-muted uppercase">{label}</p>
                <Icon name={icon as IconName} size={12} className="text-brand-600" />
              </div>
              <p className="mt-1 text-[15px] font-semibold text-ink">{value}</p>
            </div>
          ))}
        </div>

        <div className="cover-sea mt-3 rounded-2xl p-4 text-white">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[8.5px] font-semibold tracking-[0.16em] text-white/55 uppercase">Aujourd’hui</p>
              <p className="mt-1 text-[19px] leading-tight font-semibold">6 arrivées · 4 départs</p>
              <p className="mt-0.5 text-[10px] text-white/60">8 chambres encore disponibles ce soir</p>
            </div>
            <span className="rounded-full bg-white/12 px-2.5 py-1 text-[10px] font-semibold ring-1 ring-white/15">
              +12 %
            </span>
          </div>
          <div className="mt-3 flex items-end gap-1.5">
            {[38, 52, 47, 64, 72, 61, 82].map((height, index) => (
              <span
                key={index}
                className="grow-bar flex-1 rounded-sm bg-gradient-to-t from-brand-400/40 to-sun/90"
                style={{ height: `${height * 0.5}px`, animationDelay: `${300 + index * 70}ms` }}
              />
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 ring-1 ring-amber-100">
          <Icon name="sparkles" size={13} className="shrink-0 text-amber-600" />
          <p className="text-[9.5px] leading-snug text-amber-900">
            <span className="font-semibold">Copilote :</span> 3 réservations à confirmer avant demain.
          </p>
        </div>
      </div>
    </div>
  );
}

export function LandingView() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href={asRoute("/")} aria-label={`${APP_NAME} — Accueil`}>
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-[12.5px] font-medium text-ink-soft md:flex">
            <a href="#destination" className="transition hover:text-brand-700">
              Destinations
            </a>
            <a href="#fonctionnalites" className="transition hover:text-brand-700">
              Fonctionnalités
            </a>
            <a href="#fonctionnement" className="transition hover:text-brand-700">
              Comment ça marche
            </a>
            <a href="#confiance" className="transition hover:text-brand-700">
              Données & sécurité
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href={asRoute("/login")}
              className="rounded-xl px-3 py-2 text-[12px] font-semibold text-ink-soft transition hover:bg-white hover:text-ink"
            >
              Se connecter
            </Link>
            <LinkButton href="/register" size="sm" iconRight="arrow-right" className="hidden sm:inline-flex">
              Créer un compte
            </LinkButton>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(10,102,89,0.16),transparent_42%),radial-gradient(circle_at_88%_18%,rgba(244,183,64,0.18),transparent_38%)]" />
          <div className="hero-orb pointer-events-none absolute -top-24 -left-24 size-[420px] rounded-full bg-brand-200/30 blur-3xl" />
          <div
            className="hero-orb pointer-events-none absolute top-24 right-[-6rem] size-[380px] rounded-full bg-sun/20 blur-3xl"
            style={{ animationDelay: "3s" }}
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20 lg:pb-24">
            <div>
              <div className="reveal-now">
                <Badge tone="brand" dot>
                  PWA · pilotage voyages
                </Badge>
              </div>
              <h1
                className="reveal-now mt-4 text-[34px] leading-[1.08] font-semibold tracking-[-0.045em] text-ink sm:text-[46px] lg:text-[54px]"
                style={{ animationDelay: "80ms" }}
              >
                Toute votre agence,
                <br className="hidden sm:block" /> même sans connexion.
              </h1>
              <p
                className="reveal-now mt-4 max-w-xl text-[14px] leading-relaxed text-ink-soft sm:text-[15px]"
                style={{ animationDelay: "160ms" }}
              >
                Réservations, hôtels, clients, agences partenaires, paiements et factures réunis dans une
                interface mobile-first. Un copilote lit vos chiffres, et vos données restent d’abord sur
                votre appareil.
              </p>
              <div className="reveal-now mt-6 flex flex-wrap items-center gap-2.5" style={{ animationDelay: "240ms" }}>
                <LinkButton href="/register" iconRight="arrow-right">
                  Créer mon espace
                </LinkButton>
                <LinkButton href="/login" variant="outline" icon="lock">
                  Se connecter
                </LinkButton>
                <Link
                  href={asRoute("/reservations")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2 text-[12px] font-semibold text-brand-700 transition hover:text-brand-900"
                >
                  Explorer sans compte
                  <Icon name="arrow-right" size={13} />
                </Link>
              </div>
              <p className="reveal-now mt-4 text-[10.5px] text-muted" style={{ animationDelay: "300ms" }}>
                Sans carte bancaire · Installable sur mobile · Français & TND
              </p>
              <dl className="mt-8 grid max-w-lg grid-cols-3 gap-3 border-t border-line pt-5">
                {STATS.map((stat, index) => (
                  <div key={stat.label} className="reveal-now" style={{ animationDelay: `${380 + index * 80}ms` }}>
                    <dt className="text-[19px] font-semibold tracking-[-0.03em] text-ink">{stat.value}</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-snug text-muted">{stat.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="reveal-now" style={{ animationDelay: "220ms" }}>
              <PreviewCard />
            </div>
          </div>

          {/* Destination marquee */}
          <div className="relative border-y border-line bg-white/70 py-3">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-canvas to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-canvas to-transparent" />
            <div className="flex w-max marquee-track">
              {[...MARQUEE, ...MARQUEE].map((city, index) => (
                <span
                  key={`${city}-${index}`}
                  className="flex items-center gap-2 px-5 text-[11px] font-medium tracking-[0.02em] text-ink-soft"
                >
                  <span className="size-1 rounded-full bg-sun" />
                  {city}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Destinations */}
        <section id="destination" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 lg:pt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-brand-700 uppercase">
                  Terrain de jeu
                </p>
                <h2 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[34px]">
                  Trois terres, un seul pilotage.
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  Du bleu de Sidi Bou Saïd aux dunes du Grand Sud : vos hôtels, tarifs et disponibilités
                  suivent la même logique, saison après saison.
                </p>
              </div>
              <LinkButton href="/hotels" variant="outline" size="sm" iconRight="arrow-right">
                Voir le catalogue
              </LinkButton>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DESTINATIONS.map((item, index) => (
                <DestinationCard key={item.id} item={item} index={index} />
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="fonctionnalites" className="mt-14 scroll-mt-20 border-y border-line bg-white/70">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-brand-700 uppercase">
                {APP_TAGLINE}
              </p>
              <h2 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[34px]">
                Les opérations du quotidien, sans dispersion.
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Chaque module partage les mêmes règles métier : disponibilité par nuit, statuts contrôlés,
                soldes justes et factures cohérentes.
              </p>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature, index) => (
                <div
                  key={feature.title}
                  className="reveal group rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_18px_40px_-30px_rgba(10,102,89,0.5)]"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-white">
                    <Icon name={feature.icon} size={18} />
                  </span>
                  <h3 className="mt-3 text-[13.5px] font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{feature.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Steps */}
        <section id="fonctionnement" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-brand-700 uppercase">
                  En trois étapes
                </p>
                <h2 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[34px]">
                  De la première fiche au premier snapshot.
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  Pas de migration forcée : commencez en local, ajoutez MongoDB quand vous êtes prêt.
                </p>
                <LinkButton href="/register" variant="outline" className="mt-5" icon="plus">
                  Commencer maintenant
                </LinkButton>
              </div>
              <ol className="space-y-3">
                {STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="reveal flex gap-3 rounded-2xl border border-line bg-white p-4"
                    style={{ animationDelay: `${index * 90}ms` }}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-700 text-[12px] font-semibold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">{step.title}</h3>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Trust */}
        <section id="confiance" className="scroll-mt-20 border-y border-line bg-brand-950 text-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-brand-300 uppercase">
                Données & sécurité
              </p>
              <h2 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.035em] sm:text-[34px]">
                Vos données restent chez vous.
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-white/60">
                VoyaPro est local-first par conception. Le serveur ajoute la persistance et les comptes,
                pas une dépendance permanente.
              </p>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {TRUST.map((item, index) => (
                <div
                  key={item.title}
                  className="reveal rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-white/10 text-sun">
                    <Icon name={item.icon} size={17} />
                  </span>
                  <h3 className="mt-3 text-[13px] font-semibold">{item.title}</h3>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-white/55">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="relative overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-amber-50 p-6 sm:p-10">
            <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-sun/20 blur-3xl" />
            <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div className="max-w-xl">
                <h2 className="text-[24px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[30px]">
                  Prêt à piloter votre activité ?
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  Créez votre espace en quelques secondes et commencez avec la démo.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <LinkButton href="/register" iconRight="arrow-right">
                  Créer mon espace
                </LinkButton>
                <LinkButton href="/login" variant="outline">
                  J’ai déjà un compte
                </LinkButton>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-[10.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} {APP_NAME} · Pilotage de voyages en Tunisie</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href={asRoute("/login")} className="transition hover:text-ink">
              Connexion
            </Link>
            <Link href={asRoute("/register")} className="transition hover:text-ink">
              Créer un compte
            </Link>
            <Link href={asRoute("/offline")} className="transition hover:text-ink">
              Mode hors ligne
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
