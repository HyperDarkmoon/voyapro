import Link from "next/link";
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
    text: "Le premier compte devient administrateur. Chaque donnée est rattachée à votre espace de travail.",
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

function PreviewCard() {
  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <div className="pointer-events-none absolute -inset-6 rounded-[36px] bg-brand-900/10 blur-2xl" />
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
                className="flex-1 rounded-sm bg-gradient-to-t from-brand-400/40 to-sun/90"
                style={{ height: `${height * 0.5}px` }}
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
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20 lg:pb-24">
            <div>
              <Badge tone="brand" dot>
                PWA · pilotage voyages
              </Badge>
              <h1 className="mt-4 text-[34px] leading-[1.08] font-semibold tracking-[-0.045em] text-ink sm:text-[46px] lg:text-[54px]">
                Toute votre agence,
                <br className="hidden sm:block" /> même sans connexion.
              </h1>
              <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink-soft sm:text-[15px]">
                Réservations, hôtels, clients, agences partenaires, paiements et factures réunis dans une
                interface mobile-first. Un copilote lit vos chiffres, et vos données restent d’abord sur
                votre appareil.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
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
              <p className="mt-4 text-[10.5px] text-muted">
                Sans carte bancaire · Installable sur mobile · Français & TND
              </p>
              <dl className="mt-8 grid max-w-lg grid-cols-3 gap-3 border-t border-line pt-5">
                {STATS.map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[19px] font-semibold tracking-[-0.03em] text-ink">{stat.value}</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-snug text-muted">{stat.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <PreviewCard />
          </div>
        </section>

        {/* Features */}
        <section id="fonctionnalites" className="scroll-mt-20 border-y border-line bg-white/70">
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
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="group rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_18px_40px_-30px_rgba(10,102,89,0.5)]"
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
                    className="flex gap-3 rounded-2xl border border-line bg-white p-4"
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
              {TRUST.map((item) => (
                <div key={item.title} className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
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
                  Créez votre espace en quelques secondes. Le premier compte devient administrateur et
                  vous pouvez commencer avec la démo.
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
