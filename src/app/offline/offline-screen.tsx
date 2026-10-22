"use client";

import { Icon, type IconName } from "@/components/icons";
import { useOnline } from "@/components/pwa";
import { useDatabase, useStoreReady, pendingSyncCount } from "@/lib/store";
import { dashboardMetrics } from "@/lib/domain";
import { formatDateTime, formatMoney } from "@/lib/format";
import { APP_TAGLINE, APP_NAME } from "@/lib/config";

const QUICK_LINKS: { href: string; label: string; hint: string; icon: IconName }[] = [
  { href: "/", label: "Tableau de bord", hint: "Vue d’ensemble", icon: "home" },
  { href: "/reservations", label: "Réservations", hint: "Séjours & options", icon: "calendar" },
  { href: "/hotels", label: "Hôtels", hint: "Tarifs & disponibilités", icon: "building" },
  { href: "/clients", label: "Clients", hint: "Fiches & historique", icon: "users" },
  { href: "/finance", label: "Finances", hint: "Paiements & factures", icon: "wallet" },
  { href: "/assistant", label: "Copilote", hint: "Analyses & prévisions", icon: "sparkles" },
];

const CAPABILITIES = [
  {
    title: "Consulter et rechercher",
    description: "Réservations, hôtels, clients, agences et finances restent accessibles.",
  },
  {
    title: "Créer et modifier",
    description: "Chaque changement est enregistré sur cet appareil, sans perdre votre travail.",
  },
  {
    title: "Encaisser et facturer",
    description: "Soldes, paiements et factures continuent d’être calculés localement.",
  },
  {
    title: "Utiliser le copilote",
    description: "Prévisions, risques et conseils tarifaires fonctionnent sans connexion.",
  },
];

function BrandMark() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="cover-sea relative grid size-10 shrink-0 place-items-center rounded-[14px] shadow-lg ring-1 ring-white/20">
        <span className="relative -mt-0.5 text-[21px] leading-none font-bold tracking-[-0.08em] text-white">V</span>
        <span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full bg-sun ring-2 ring-brand-900/20" />
      </span>
      <span className="leading-none">
        <span className="block text-[18px] font-semibold tracking-[-0.04em] text-white">
          Voya<span className="text-brand-300">Pro</span>
        </span>
        <span className="mt-1 block text-[9px] font-medium tracking-[0.14em] text-white/40 uppercase">
          {APP_TAGLINE}
        </span>
      </span>
    </span>
  );
}

function StatusRow({
  icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: IconName;
  label: string;
  value: string;
  tone?: "neutral" | "success" | "warning";
}) {
  const toneClass =
    tone === "success"
      ? "bg-emerald-400/15 text-emerald-300"
      : tone === "warning"
        ? "bg-amber-400/15 text-amber-300"
        : "bg-white/[0.07] text-white/60";

  return (
    <div className="flex items-center gap-2.5">
      <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${toneClass}`}>
        <Icon name={icon} size={13} />
      </span>
      <span className="min-w-0 flex-1 text-[11.5px] text-white/55">{label}</span>
      <span className="text-right text-[11px] font-semibold text-white/90">{value}</span>
    </div>
  );
}

export function OfflineScreen() {
  const db = useDatabase();
  const ready = useStoreReady();
  const online = useOnline();
  const pending = pendingSyncCount(db);
  const metrics = dashboardMetrics(db);
  const activeHotels = db.hotels.filter((hotel) => hotel.status === "active").length;
  const activeAgencies = db.agencies.filter((agency) => agency.status === "active").length;
  const lastOperation = db.outbox[0]?.at ?? null;
  const recentOperations = db.outbox.slice(0, 4);

  const retry = () => window.location.reload();

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#041b18] text-white">
      {/* Ambient brand glow + fine grid, no network assets required. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-48 -right-32 size-[560px] rounded-full bg-brand-500/25 blur-[130px]" />
        <div className="absolute top-1/3 -left-48 size-[460px] rounded-full bg-sun/10 blur-[130px]" />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "26px 26px",
          }}
        />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-8">
        <header className="flex items-center justify-between gap-4">
          <BrandMark />
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold ring-1 ${
                online
                  ? "bg-emerald-400/10 text-emerald-300 ring-emerald-300/20"
                  : "bg-amber-400/10 text-amber-200 ring-amber-300/20"
              }`}
            >
              <span className={`size-1.5 rounded-full ${online ? "bg-emerald-400" : "animate-pulse bg-amber-400"}`} />
              {online ? "Connexion rétablie" : "Hors ligne"}
            </span>
            <span className="hidden text-[10px] text-white/30 sm:block">v0.1 · démo</span>
          </div>
        </header>

        <main className="mt-6 space-y-5 sm:mt-8">
          {/* Hero */}
          <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.055] p-5 shadow-[0_24px_70px_-30px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-7">
            <div className="pointer-events-none absolute -top-24 right-0 size-64 rounded-full bg-brand-400/10 blur-3xl" />
            <div className="relative grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-center">
              <div>
                <div className="flex items-center gap-3">
                  <span className="relative">
                    <span
                      className={`absolute inset-0 rounded-2xl ${
                        online ? "bg-emerald-400/20" : "animate-ping bg-red-400/20"
                      }`}
                    />
                    <span
                      className={`relative grid size-14 place-items-center rounded-2xl ring-1 ${
                        online
                          ? "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30"
                          : "bg-red-400/10 text-red-300 ring-red-300/25"
                      }`}
                    >
                      <Icon name={online ? "check-circle" : "wifi-off"} size={27} />
                    </span>
                  </span>
                  <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] text-white/60 uppercase ring-1 ring-white/10">
                    {online ? "Réseau disponible" : "Mode hors ligne"}
                  </span>
                </div>

                <h1 className="mt-5 max-w-xl text-[30px] leading-[1.08] font-semibold tracking-[-0.04em] text-white sm:text-[40px]">
                  {online ? "Connexion rétablie." : "Vous êtes hors ligne."}
                </h1>
                <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-white/60 sm:text-[14px]">
                  {online
                    ? "Votre appareil a retrouvé le réseau. Vous pouvez reprendre le pilotage de vos opérations ; les écritures en attente vont être synchronisées."
                    : "Pas d’inquiétude : VoyaPro continue de fonctionner. Vos réservations, vos hôtels et vos finances restent disponibles sur cet appareil, sans connexion."}
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  {online ? (
                    // A full document navigation lets the service worker serve the cached app shell offline.
                    // eslint-disable-next-line @next/next/no-html-link-for-pages
                    <a
                      href="/"
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-brand-900 shadow-lg transition active:scale-[0.98]"
                    >
                      Reprendre le pilotage
                      <Icon name="arrow-right" size={16} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={retry}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-brand-900 shadow-lg transition active:scale-[0.98]"
                    >
                      <Icon name="refresh" size={16} />
                      Réessayer la connexion
                    </button>
                  )}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a
                    href="/"
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-white/[0.06] px-4 text-[13px] font-semibold text-white/80 ring-1 ring-white/15 transition hover:bg-white/[0.1] active:scale-[0.98]"
                  >
                    <Icon name="home" size={16} />
                    Ouvrir l’application
                  </a>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-[10px] text-white/35">
                  <Icon name="lock" size={11} />
                  Données locales
                  {lastOperation && <> · dernière écriture {formatDateTime(lastOperation)}</>}
                </p>
              </div>

              {/* Connection summary */}
              <div className="rounded-2xl border border-white/10 bg-[#031310]/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-white/40 uppercase">État de l’appareil</p>
                  <Icon name="shield" size={14} className="text-white/30" />
                </div>
                <div className="space-y-2.5">
                  <StatusRow
                    icon={online ? "cloud" : "cloud-off"}
                    label="Réseau"
                    value={online ? "Connecté" : "Indisponible"}
                    tone={online ? "success" : "warning"}
                  />
                  <StatusRow
                    icon="lock"
                    label="Données"
                    value={ready ? "Disponibles hors ligne" : "Chargement…"}
                    tone={ready ? "success" : "neutral"}
                  />
                  <StatusRow
                    icon="refresh"
                    label="Synchronisation"
                    value={pending === 0 ? "À jour" : `${pending} en attente`}
                    tone={pending === 0 ? "success" : "warning"}
                  />
                </div>

                <div className="mt-4 rounded-xl bg-white/[0.045] p-3 ring-1 ring-white/[0.08]">
                  <p className="text-[10px] font-medium tracking-wide text-white/40 uppercase">Reste à encaisser</p>
                  <p className="mt-1">
                    <span className="tabular text-[24px] leading-none font-semibold tracking-[-0.03em] text-white">
                      {formatMoney(metrics.pendingRevenue)}
                    </span>
                  </p>
                  <p className="mt-1.5 text-[10px] leading-snug text-white/40">
                    {ready ? metrics.activeBookings : "—"} séjour(s) actif(s) ·{" "}
                    {ready ? metrics.unpaidInvoices : "—"} facture(s) ouverte(s)
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Data snapshot */}
          <section>
            <div className="mb-2.5 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-white/35 uppercase">Sur cet appareil</p>
                <h2 className="mt-1 text-[16px] font-semibold tracking-[-0.02em] text-white">Vos données restent disponibles</h2>
              </div>
              <span className="hidden text-[10px] text-white/30 sm:block">Stockage local · aucune connexion requise</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Réservations actives", value: metrics.activeBookings, icon: "calendar" as IconName },
                { label: "Hôtels actifs", value: activeHotels, icon: "building" as IconName },
                { label: "Clients", value: db.clients.length, icon: "users" as IconName },
                { label: "Agences actives", value: activeAgencies, icon: "compass" as IconName },
                { label: "Factures ouvertes", value: metrics.unpaidInvoices, icon: "receipt" as IconName },
                { label: "En attente de sync.", value: pending, icon: "refresh" as IconName },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-white/[0.045] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] leading-tight font-medium text-white/40">{item.label}</span>
                    <Icon name={item.icon} size={13} className="shrink-0 text-white/25" />
                  </div>
                  <p className="tabular mt-2 text-[23px] leading-none font-semibold tracking-[-0.03em] text-white">
                    {ready ? item.value : "—"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Quick access */}
          <section>
            <div className="mb-2.5 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-white/35 uppercase">Accès rapide</p>
                <h2 className="mt-1 text-[16px] font-semibold tracking-[-0.02em] text-white">Vos écrans, même sans réseau</h2>
              </div>
              <span className="hidden text-[10px] text-white/30 sm:block">Les pages déjà visitées restent accessibles</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] px-3.5 py-3.5 transition hover:bg-white/[0.085] active:scale-[0.99]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-400/10 text-brand-300 ring-1 ring-white/10">
                    <Icon name={link.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-semibold text-white/90">{link.label}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-white/35">{link.hint}</span>
                  </span>
                  <Icon
                    name="chevron-right"
                    size={14}
                    className="shrink-0 text-white/20 transition group-hover:translate-x-0.5 group-hover:text-white/60"
                  />
                </a>
              ))}
            </div>
          </section>

          <div className="grid gap-3 lg:grid-cols-2">
            {/* Capabilities */}
            <section className="rounded-[22px] border border-white/10 bg-white/[0.045] p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/15">
                  <Icon name="check-circle" size={16} />
                </span>
                <div>
                  <h2 className="text-[13px] font-semibold text-white">Disponible hors ligne</h2>
                  <p className="text-[10px] text-white/35">Les fonctions essentielles continuent de fonctionner</p>
                </div>
              </div>
              <ul className="mt-4 space-y-3">
                {CAPABILITIES.map((capability) => (
                  <li key={capability.title} className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-brand-400/15 text-brand-300">
                      <Icon name="check" size={10} />
                    </span>
                    <span>
                      <span className="block text-[11.5px] font-semibold text-white/85">{capability.title}</span>
                      <span className="mt-0.5 block text-[10.5px] leading-relaxed text-white/40">{capability.description}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Outbox */}
            <section className="rounded-[22px] border border-white/10 bg-white/[0.045] p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 place-items-center rounded-xl bg-sky-400/10 text-sky-300 ring-1 ring-sky-300/15">
                    <Icon name="refresh" size={16} />
                  </span>
                  <div>
                    <h2 className="text-[13px] font-semibold text-white">File de synchronisation</h2>
                    <p className="text-[10px] text-white/35">Vos dernières écritures locales</p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-1 text-[9.5px] font-semibold ring-1 ${
                    pending > 0
                      ? "bg-amber-400/10 text-amber-200 ring-amber-300/20"
                      : "bg-emerald-400/10 text-emerald-300 ring-emerald-300/20"
                  }`}
                >
                  {pending > 0 ? `${pending} en attente` : "À jour"}
                </span>
              </div>

              {recentOperations.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {recentOperations.map((operation) => (
                    <li key={operation.id} className="flex items-center gap-2.5">
                      <span
                        className={`grid size-6 shrink-0 place-items-center rounded-full ${
                          operation.synced
                            ? "bg-emerald-400/10 text-emerald-300"
                            : "bg-amber-400/10 text-amber-300"
                        }`}
                      >
                        <Icon name={operation.synced ? "check" : "clock"} size={11} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[10.5px] text-white/55">{operation.label}</span>
                      <span className="shrink-0 text-[9px] text-white/25">
                        {operation.synced ? "Synchronisé" : "En attente"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 rounded-xl bg-white/[0.035] px-3 py-4 text-center ring-1 ring-white/[0.06]">
                  <Icon name="check-circle" size={20} className="mx-auto text-emerald-300/70" />
                  <p className="mt-1.5 text-[11px] font-medium text-white/70">Aucune opération en attente</p>
                  <p className="text-[10px] text-white/35">Vos données locales sont à jour.</p>
                </div>
              )}

              <p className="mt-3 text-[10px] leading-relaxed text-white/30">
                Les écritures effectuées hors ligne sont conservées puis marquées synchronisées dès que le réseau revient.
                Vous pouvez aussi gérer cette file depuis les réglages.
              </p>
            </section>
          </div>

          {/* Reassurance */}
          <section className="flex flex-col gap-3 rounded-[22px] border border-brand-300/15 bg-brand-400/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-brand-300 ring-1 ring-white/10">
                <Icon name="shield" size={17} />
              </span>
              <div>
                <p className="text-[12px] font-semibold text-white/90">Vos données ne quittent pas cet appareil</p>
                <p className="mt-0.5 max-w-2xl text-[10.5px] leading-relaxed text-white/40">
                  VoyaPro fonctionne en local-first : les réservations, paiements et factures sont stockés dans le
                  navigateur. Une fois la connexion revenue, les modifications en attente sont prêtes à être
                  synchronisées.
                </p>
              </div>
            </div>
            <a
              href="/settings"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] px-3 text-[11px] font-semibold text-white/75 ring-1 ring-white/15 transition hover:bg-white/[0.12]"
            >
              <Icon name="settings" size={13} />
              Réglages
            </a>
          </section>
        </main>

        <footer className="mt-7 flex flex-col gap-1.5 border-t border-white/10 pt-4 text-[9.5px] text-white/25 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {APP_NAME} · version démo 0.1 · données fictives
          </span>
          <span className="flex items-center gap-1.5">
            <span className={`size-1 rounded-full ${online ? "bg-emerald-400" : "bg-amber-400"}`} />
            {online ? "Le réseau est de nouveau disponible." : "Réessayez dès que le réseau revient."}
          </span>
        </footer>
      </div>
    </div>
  );
}
