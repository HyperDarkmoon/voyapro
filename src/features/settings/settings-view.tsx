"use client";

import Link from "next/link";
import { Avatar, Badge, Button, Card, InfoRow, PageHeader, PageSkeleton, useToast } from "@/components/ui";
import { Icon } from "@/components/icons";
import { InstallCard, PwaPanel, clearPwaCaches } from "@/components/pwa";
import { BackendPanel } from "@/components/backend-panel";
import { AuthPanel } from "@/components/auth-panel";
import { useAuth } from "@/components/auth-provider";
import { AUTH_ROLE_LABELS } from "@/lib/auth";
import { APP_DESCRIPTION, APP_NAME, COMPANY } from "@/lib/config";
import { dashboardMetrics } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { resetDemoData, useDatabase, useStoreReady } from "@/lib/store";

const MODULES = [
  {
    title: "Copilote local",
    description: "Questions en langage naturel, signaux prioritaires et prévisions calculées hors ligne.",
    status: "Actif",
    tone: "success" as const,
  },
  {
    title: "Backend MongoDB",
    description: "Données validées, synchronisation automatique, détection des conflits et sauvegarde MongoDB atomique.",
    status: "Actif",
    tone: "success" as const,
  },
  {
    title: "Comptes & sessions",
    description: "Création de compte, connexion, cookie httpOnly et mots de passe hachés avec scrypt.",
    status: "Actif",
    tone: "success" as const,
  },
  {
    title: "Tarification dynamique",
    description: "Recommandation par hôtel (saison, occupation, note, concurrence) applicable en un geste.",
    status: "Actif",
    tone: "success" as const,
  },
  {
    title: "Prévision d’occupation & revenus",
    description: "Projection à 7 et 30 jours basée sur les séjours, la saisonnalité et le pickup.",
    status: "Actif",
    tone: "success" as const,
  },
  {
    title: "Assistant conversationnel LLM",
    description: "Interface prête : brancher un fournisseur (OpenAI, Mistral, Ollama) côté serveur via une route API.",
    status: "Prévu",
    tone: "neutral" as const,
  },
  {
    title: "Relances automatiques",
    description: "Séquences e-mail/SMS pour les factures en retard et les options non confirmées.",
    status: "Prévu",
    tone: "neutral" as const,
  },
  {
    title: "OCR & rapprochement bancaire",
    description: "Import de factures fournisseurs et lettrage automatique des règlements.",
    status: "Exploration",
    tone: "neutral" as const,
  },
];

export function SettingsView() {
  const db = useDatabase();
  const ready = useStoreReady();
  const toast = useToast();
  const { user } = useAuth();

  if (!ready) return <PageSkeleton />;

  const profileName = user?.name ?? "Visiteur";
  const profileRole = user ? AUTH_ROLE_LABELS[user.role] : "Mode local";
  const profileMeta = user ? user.email : "Aucun compte connecté";

  const metrics = dashboardMetrics(db);
  const totalRows =
    db.clients.length +
    db.hotels.length +
    db.bookings.length +
    db.agencies.length +
    db.payments.length +
    db.invoices.length;

  const storageKb = new TextEncoder().encode(JSON.stringify(db)).length / 1024;

  const exportData = () => {
    try {
      const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `voyapro-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast("Export JSON téléchargé.");
    } catch {
      toast("Export impossible sur cet appareil.", "danger");
    }
  };

  return (
    <div className="animate-rise space-y-5">
      <PageHeader
        eyebrow="Application"
        title="Réglages"
        subtitle="Profil, compte, PWA, backend MongoDB, stockage local et feuille de route."
        action={<Badge tone="brand">v0.3 · comptes</Badge>}
      />

      {/* Profile */}
      <Card className="overflow-hidden">
        <div className="cover-sea flex items-center gap-4 p-5 text-white">
          <Avatar name={profileName} tone={1} size="lg" className="ring-2 ring-white/20" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-semibold tracking-[-0.02em]">{profileName}</p>
            <p className="text-[12px] text-white/70">{profileRole}</p>
            <p className="mt-1 truncate text-[10.5px] text-white/50">{profileMeta}</p>
          </div>
          <Icon name="shield" size={20} className="shrink-0 text-white/60" />
        </div>
        <div className="divide-y divide-line px-4">
          <InfoRow label="Devise" value="Dinar tunisien (TND)" icon="wallet" />
          <InfoRow label="Langue & formats" value="Français · fr-FR" icon="globe" />
          <InfoRow label="Données" value="Local + synchronisation MongoDB avec compte" icon="database" />
          <InfoRow
            label="Mode"
            value={user ? "Compte connecté" : "Local, sans compte"}
            icon="info"
          />
        </div>
      </Card>

      {/* Account */}
      <section>
        <h2 className="mb-2 text-[13px] font-semibold text-ink">Compte & session</h2>
        <AuthPanel />
      </section>

      {/* Install */}
      <div id="pwa" className="scroll-mt-20">
        <InstallCard />
      </div>

      {/* PWA panel */}
      <section>
        <h2 className="mb-2 text-[13px] font-semibold text-ink">Application & hors ligne</h2>
        <PwaPanel />
      </section>

      {/* Backend */}
      <section>
        <h2 className="mb-2 text-[13px] font-semibold text-ink">Backend & synchronisation</h2>
        <BackendPanel />
      </section>

      {/* Data */}
      <Card className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">Données locales</h2>
            <p className="mt-0.5 text-[11px] text-muted">Instantané de la base embarquée (localStorage).</p>
          </div>
          <Badge tone="success" dot>
            Local
          </Badge>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            ["Clients", db.clients.length],
            ["Hôtels", db.hotels.length],
            ["Réservations", db.bookings.length],
            ["Agences", db.agencies.length],
            ["Paiements", db.payments.length],
            ["Factures", db.invoices.length],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-canvas px-2 py-2.5">
              <p className="tabular text-[17px] leading-none font-semibold text-ink">{value}</p>
              <p className="mt-1 text-[9.5px] font-medium tracking-wide text-muted uppercase">{label}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 divide-y divide-line">
          <InfoRow label="Enregistrements" value={totalRows} icon="chart" />
          <InfoRow
            label="Taille du stockage"
            value={`${storageKb.toFixed(1)} Ko`}
            icon="cloud"
          />
          <InfoRow label="Encaissé ce mois" value={formatMoney(metrics.revenueMonth)} icon="coins" />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon="download" onClick={exportData}>
            Exporter en JSON
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon="refresh"
            onClick={async () => {
              await clearPwaCaches();
              toast("Cache applicatif vidé.", "info");
            }}
          >
            Vider le cache
          </Button>
          <Button
            size="sm"
            variant="danger"
            icon="trash"
            onClick={() => {
              if (window.confirm("Réinitialiser la démo ? Toutes les modifications locales seront perdues.")) {
                resetDemoData();
                toast("Données de démonstration restaurées.");
              }
            }}
          >
            Réinitialiser
          </Button>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted">
          L’export contient l’intégralité des entités et le journal de synchronisation. Aucune donnée ne quitte
          l’appareil en mode local ; avec un compte, elles sont synchronisées automatiquement avec votre espace.
        </p>
      </Card>

      {/* Modules */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink">Modules & feuille de route</h2>
          <Badge tone="brand">{MODULES.filter((module) => module.status === "Actif").length} actifs</Badge>
        </div>
        <Card className="divide-y divide-line">
          {MODULES.map((module) => (
            <div key={module.title} className="flex items-start gap-3 p-4">
              <span
                className={
                  module.tone === "success"
                    ? "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"
                    : "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-ink/5 text-muted"
                }
              >
                <Icon name={module.tone === "success" ? "sparkles" : "clock"} size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[12.5px] font-semibold text-ink">{module.title}</p>
                  <Badge tone={module.tone}>{module.status}</Badge>
                </div>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{module.description}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* About */}
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="cover-sea grid size-10 shrink-0 place-items-center rounded-2xl">
            <span className="text-[20px] leading-none font-bold tracking-[-0.08em] text-white">V</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink">{APP_NAME} · version démo 0.1</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{APP_DESCRIPTION}</p>
            <p className="mt-1.5 text-[10px] text-muted">
              Next.js · React · Tailwind · PWA · données locales
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link
                href="/assistant"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 px-2.5 text-[11px] font-semibold text-brand-700"
              >
                <Icon name="sparkles" size={12} />
                Copilote
              </Link>
              <Link
                href="/finance?tab=invoices"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-ink-soft ring-1 ring-line"
              >
                <Icon name="receipt" size={12} />
                Factures
              </Link>
            </div>
          </div>
        </div>
      </Card>

      <p className="pb-2 text-center text-[10px] text-muted">
        {APP_NAME} — {COMPANY.name} · {COMPANY.email}
      </p>
    </div>
  );
}
