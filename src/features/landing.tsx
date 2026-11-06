"use client";
import { LanguageSwitcher } from "@/components/language";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/app-shell";
import { Icon, type IconName } from "@/components/icons";
import { LinkButton } from "@/components/ui";

const modules: { icon: IconName; title: string; text: string; href: string }[] =
  [
    {
      icon: "calendar",
      title: "Chaque séjour, bien orchestré.",
      text: "Du premier devis au dernier check-out. Réservations, disponibilités et dossiers clients au même endroit.",
      href: "/reservations",
    },
    {
      icon: "wallet",
      title: "Des comptes toujours clairs.",
      text: "Encaissements, soldes et factures. Gardez une vue précise sur votre activité et vos partenaires.",
      href: "/finance",
    },
    {
      icon: "sparkles",
      title: "Une longueur d’avance.",
      text: "Un copilote pour lire vos chiffres, anticiper l’occupation et vous aider à choisir vos prochains tarifs.",
      href: "/assistant",
    },
  ];

function Airplane() {
  useLanguage();
  return (
    <svg
      viewBox="0 0 640 320"
      role="img"
      aria-label={t("Avion de ligne en vol")}
      className="landing-airplane"
    >
      <defs>
        <linearGradient id="plane-body" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".5" stopColor="#f6fafb" />
          <stop offset="1" stopColor="#93b7c7" />
        </linearGradient>
        <linearGradient id="plane-wing">
          <stop stopColor="#d2e2e9" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <filter id="plane-shadow">
          <feDropShadow
            dx="0"
            dy="18"
            stdDeviation="12"
            floodColor="#123b52"
            floodOpacity=".22"
          />
        </filter>
      </defs>
      <g filter="url(#plane-shadow)" transform="rotate(-12 320 160)">
        <path d="m273 157-70-123 29-3 144 127Z" fill="#cedee5" />
        <path d="m112 164-65-75 34-5 97 83Z" fill="#0a6659" />
        <path
          d="M74 161c78-15 285-26 407-10 36 5 72 20 83 34-17 20-59 24-101 21l-331-14-57-13Z"
          fill="url(#plane-body)"
        />
        <path d="m279 184-42 116 39 1 130-111Z" fill="url(#plane-wing)" />
        <path d="m83 172-49 41 25 4 110-36Z" fill="#d7e6ec" />
        <path d="m480 158 22 8 10 12-32-3Z" fill="#123e54" />
        <path d="M129 175h304" stroke="#0a6659" strokeWidth="3" />
        {Array.from({ length: 19 }, (_, i) => (
          <rect
            key={i}
            x={153 + i * 15}
            y="158"
            width="7"
            height="8"
            rx="3"
            fill="#31596c"
          />
        ))}
        <path
          d="m345 231 50-6c12 3 13 21 1 25l-48 1c-14-2-17-16-3-20Z"
          fill="#e9f1f4"
        />
        <ellipse cx="395" cy="237" rx="7" ry="12" fill="#284c60" />
        <text
          x="150"
          y="189"
          fill="#0a6659"
          fontSize="9"
          fontWeight="700"
          letterSpacing="3"
        >
          {t("VOYA")}
        </text>
      </g>
    </svg>
  );
}

export function LandingView() {
  useLanguage();
  return (
    <div className="landing-page">
      <header className="landing-header">
        <Link href="/" aria-label={t("VoyaPro — accueil")}>
          <Logo />
        </Link>
        <nav
          aria-label={t("Navigation principale")}
          className="hidden items-center gap-7 text-sm md:flex"
        >
          <a href="#experiences">{t("L’expérience")}</a>
          <a href="#outils">{t("Vos outils")}</a>
          <a href="#omra">{t("L’Omra")}</a>
        </nav>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link href="/login" className="text-xs font-semibold sm:text-sm">
            {t("Connexion")}
          </Link>
          <div className="landing-header-cta">
            <LinkButton href="/register" size="sm" iconRight="arrow-up-right">
              {t("Créer mon espace")}
            </LinkButton>
          </div>
        </div>
      </header>
      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-eyebrow">
              <span className="size-2 rounded-full bg-brand-600" />
              {t("POUR LES AGENCES QUI FONT VOYAGER")}
            </p>
            <h1>
              {t("Le voyage commence.")}
              <br />
              <span>{t("L’esprit libre.")}</span>
            </h1>
            <p className="landing-intro">
              {t(
                "Moins de gestion. Plus d’horizons. Réunissez vos séjours, vos clients et vos finances dans un espace qui vous suit partout.",
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/register" iconRight="arrow-up-right">
                {t("Créer mon espace")}
              </LinkButton>
              <LinkButton href="/reservations" variant="outline" icon="compass">
                {t("Explorer la démo")}
              </LinkButton>
            </div>
            <p className="mt-5 flex items-center gap-2 text-xs text-muted">
              <Icon name="wifi-off" size={14} />
              {t("Votre agence vous suit. Même hors connexion.")}
            </p>
            <div className="landing-mini-stats">
              <div>
                <strong>01</strong>
                <span>{t("espace pour tout piloter")}</span>
              </div>
              <div>
                <strong>07</strong>
                <span>{t("modules connectés")}</span>
              </div>
              <div>
                <strong>∞</strong>
                <span>{t("de nouveaux horizons")}</span>
              </div>
            </div>
          </div>
          <div className="landing-flight-scene">
            <Image
              unoptimized
              src="/images/flight.jpg"
              alt={t("Une aile d’avion au-dessus des nuages au soleil levant")}
              fill
              priority
              sizes="(max-width: 900px) 100vw, 52vw"
              className="landing-sky-photo"
            />
            <div className="landing-flight-shade" />
            <div className="landing-flight-label">
              <span>{t("LE MONDE VOUS ATTEND")}</span>
              <span>35° N / 10° E</span>
            </div>
            <svg
              className="landing-flight-path"
              viewBox="0 0 600 500"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M-30 400C120 440 100 100 330 160s90 210 310-120"
                stroke="white"
                strokeOpacity=".6"
                strokeDasharray="5 8"
                strokeWidth="1.5"
              />
            </svg>
            <Airplane />
            <div className="landing-boarding">
              <div className="flex items-center gap-2 text-xs">
                <span className="grid size-7 place-items-center rounded-full bg-brand-50 text-brand-700">
                  <Icon name="plane" size={14} />
                </span>
                {t("Votre prochain chapitre")}
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <strong>{t("TUN")}</strong>
                  <small>{t("Tunis")}</small>
                </div>
                <span className="boarding-line">
                  <Icon name="plane" size={17} />
                </span>
                <div>
                  <strong>{t("WORLD")}</strong>
                  <small>{t("Sans limites")}</small>
                </div>
              </div>
              <div className="mt-4 border-t border-dashed border-line pt-3 text-[10px] tracking-widest text-muted">
                {t("VOYAPRO · PRÊT À DÉCOLLER")}
              </div>
            </div>
            <span className="landing-scene-caption">
              {t("Une nouvelle façon de faire voyager.")}
            </span>
          </div>
        </section>
        <div className="landing-ribbon">
          <span>{t("CONÇU POUR VOTRE QUOTIDIEN")}</span>
          {[
            "Réservations",
            "Hôtels",
            "Clients & agences",
            "Finances",
            "Copilote",
            "Omra",
          ].map((x) => (
            <span key={x}>{t(x)}</span>
          ))}
        </div>
        <section id="experiences" className="landing-section">
          <div className="landing-section-heading">
            <div>
              <p className="landing-eyebrow">
                {t("DES HORIZONS, PAS DES TABLEURS")}
              </p>
              <h2>
                {t("Vous créez les voyages.")}
                <br />
                {t("On simplifie le reste.")}
              </h2>
            </div>
            <p>
              {t(
                "De la Méditerranée aux lieux saints, une même attention pour chaque étape de votre activité.",
              )}
            </p>
          </div>
          <div className="landing-destinations">
            {[
              {
                img: "coast",
                label: "L’ÉVASION",
                title: "Cap sur la Méditerranée",
                text: "Séjours, hôtels & découvertes",
                href: "/hotels",
              },
              {
                img: "desert",
                label: "L’AVENTURE",
                title: "Voir plus grand",
                text: "Circuits, groupes & partenaires",
                href: "/agencies",
              },
              {
                img: "makkah",
                label: "LE SENS",
                title: "Un voyage intérieur",
                text: "Omra, préparation & guide virtuel",
                href: "/umrah",
              },
            ].map((item) => (
              <Link
                key={item.img}
                href={item.href}
                className="landing-destination"
              >
                <Image
                  unoptimized
                  src={`/images/${item.img}.jpg`}
                  alt={t(item.title)}
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                />
                <div className="landing-destination-content">
                  <span>{t(item.label)}</span>
                  <h3>{t(item.title)}</h3>
                  <p>{t(item.text)}</p>
                </div>
                <span className="landing-destination-arrow">
                  <Icon name="arrow-up-right" size={20} />
                </span>
              </Link>
            ))}
          </div>
        </section>
        <section id="outils" className="landing-section pt-0!">
          <div className="landing-section-heading">
            <div>
              <p className="landing-eyebrow">{t("VOTRE NOUVEAU COCKPIT")}</p>
              <h2>{t("Tout s’aligne.")}</h2>
            </div>
            <p>
              {t(
                "Des outils pensés pour les vraies journées d’une agence. Sur votre bureau, sur le terrain, dans votre poche.",
              )}
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {modules.map((item, i) => (
              <Link
                href={item.href}
                key={item.title}
                className="landing-module"
              >
                <div className="flex items-center justify-between">
                  <Icon name={item.icon} size={25} />
                  <span>0{t(i + 1)}</span>
                </div>
                <h3>{t(item.title)}</h3>
                <p>{t(item.text)}</p>
                <span className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-brand-700">
                  {t("Découvrir")}
                  <Icon name="arrow-right" size={14} />
                </span>
              </Link>
            ))}
          </div>
        </section>
        <section id="omra" className="landing-umrah">
          <div className="landing-umrah-image">
            <Image
              unoptimized
              src="/images/makkah.jpg"
              alt={t("La Kaaba dans la cour de la Grande Mosquée de La Mecque")}
              fill
              sizes="(max-width: 768px) 100vw, 45vw"
            />
          </div>
          <div className="landing-umrah-copy">
            <p className="landing-eyebrow text-brand-200!">
              {t("CHAQUE ÉTAPE A DU SENS")}
            </p>
            <h2>
              {t("Accompagner.")}
              <br />
              {t("Avec attention.")}
            </h2>
            <p>
              {t(
                "Un espace Omra pour préparer le départ et vivre le voyage : guide des rites, progression sauvegardée, prières, qibla et carnet personnel.",
              )}
            </p>
            <LinkButton
              href="/umrah"
              variant="outline"
              className="mt-7 border-white/30! bg-white! text-brand-950!"
              iconRight="arrow-up-right"
            >
              {t("Découvrir l’espace Omra")}
            </LinkButton>
          </div>
        </section>
        <section className="landing-section text-center">
          <p className="landing-eyebrow justify-center">
            {t("VOTRE AGENCE, PARTOUT")}
          </p>
          <h2 className="landing-cta-title">
            {t("Le réseau s’arrête.")}
            <br />
            <span>{t("Votre activité continue.")}</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-muted">
            {t(
              "Après le premier chargement, consultez vos dossiers, créez des réservations et enregistrez vos encaissements sans connexion. Vos modifications sont envoyées au retour du réseau, avec votre session active.",
            )}
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <LinkButton href="/register" iconRight="arrow-right">
              {t("Prêt pour le départ")}
            </LinkButton>
            <LinkButton href="/reservations" variant="outline">
              {t("Essayer la démo")}
            </LinkButton>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <Logo />
        <p>{t("Le voyage commence. L’esprit libre.")}</p>
        <div className="flex gap-5">
          <Link href="/login">{t("Connexion")}</Link>
          <a href="https://unsplash.com" target="_blank" rel="noreferrer">
            {t("Photographies · Unsplash")}
          </a>
        </div>
      </footer>
    </div>
  );
}
