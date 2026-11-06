"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, useToast } from "@/components/ui";
import {
  fetchBackendHealth,
  pullDatabase,
  pushDatabase,
  type BackendHealth,
} from "@/lib/api";
import { replaceDatabase, useDatabase } from "@/lib/store";

const COLLECTION_LABELS: Record<string, string> = {
  clients: "Clients",
  agencies: "Agences",
  hotels: "Hôtels",
  bookings: "Réservations",
  payments: "Paiements",
  invoices: "Factures",
  outbox: "Journal",
};

type Busy = "push" | "pull" | null;

export function BackendPanel() {
  useLanguage();
  const db = useDatabase();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const canPull = Boolean(user);
  const canPush = user?.role === "admin";

  const refresh = useCallback(async () => {
    try {
      const next = await fetchBackendHealth();
      setHealth(next);
      setError(null);
    } catch (cause) {
      setHealth(null);
      setError(
        cause instanceof Error ? cause.message : "Backend indisponible.",
      );
    } finally {
      setChecking(false);
    }
  }, []);

  // Counts are only returned to a signed-in caller, so re-check on auth changes.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    fetchBackendHealth()
      .then((next) => {
        if (cancelled) return;
        setHealth(next);
        setError(null);
      })
      .catch((cause) => {
        if (cancelled) return;
        setHealth(null);
        setError(
          cause instanceof Error ? cause.message : "Backend indisponible.",
        );
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const handleRefresh = async () => {
    setChecking(true);
    await refresh();
  };

  const handlePush = async () => {
    if (!health) return;
    if (!canPush) {
      toast("Seuls les administrateurs peuvent envoyer un snapshot.", "danger");
      return;
    }
    if (
      !window.confirm(
        t(
          "Envoyer les données locales vers MongoDB ? La version du serveur sera remplacée.",
        ),
      )
    ) {
      return;
    }
    setBusy("push");
    try {
      const result = await pushDatabase(db);
      const total = Object.values(result.counts).reduce(
        (sum, count) => sum + count,
        0,
      );
      toast(`Snapshot envoyé vers MongoDB (${total} enregistrements).`);
      await refresh();
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Envoi impossible.",
        "danger",
      );
    } finally {
      setBusy(null);
    }
  };

  const handlePull = async () => {
    if (!health) return;
    if (!canPull) {
      toast("Connectez-vous pour restaurer un snapshot.", "danger");
      return;
    }
    if (
      !window.confirm(
        t(
          "Remplacer les données locales par la dernière version MongoDB ? Les modifications locales non envoyées seront perdues.",
        ),
      )
    ) {
      return;
    }
    setBusy("pull");
    try {
      const remote = await pullDatabase();
      replaceDatabase(remote);
      toast("Données restaurées depuis MongoDB.");
      await refresh();
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Restauration impossible.",
        "danger",
      );
    } finally {
      setBusy(null);
    }
  };

  const collections = health?.collections ?? {};
  const hasCounts = Object.keys(collections).length > 0;
  const total = Object.values(collections).reduce(
    (sum, count) => sum + count,
    0,
  );

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name="database" size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Backend MongoDB")}
            </h2>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
              {t(
                "Vos modifications locales se synchronisent automatiquement avec une session active. Les outils ci-dessous permettent aussi un transfert manuel.",
              )}
            </p>
          </div>
        </div>
        {t(
          checking ? (
            <Badge tone="neutral" dot>
              {t("Vérification")}
            </Badge>
          ) : health ? (
            <Badge tone="success" dot>
              {t("Connecté")}
            </Badge>
          ) : (
            <Badge tone="danger" dot>
              {t("Hors ligne")}
            </Badge>
          ),
        )}
      </div>

      {t(
        checking ? (
          <div className="mt-3 h-[74px] animate-pulse rounded-xl bg-canvas" />
        ) : health ? (
          <div className="mt-3 rounded-xl bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold tracking-wide text-muted uppercase">
                {t("Base")}
                <span className="font-mono text-ink-soft">{t(health.db)}</span>
              </p>
              <p className="text-[10px] text-muted">
                {t(
                  hasCounts
                    ? `${total} enregistrements`
                    : user
                      ? "Compteurs indisponibles"
                      : "Connectez-vous",
                )}
              </p>
            </div>
            {t(
              hasCounts ? (
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {Object.entries(collections).map(([name, count]) => (
                    <div
                      key={name}
                      className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-line"
                    >
                      <p className="tabular text-[15px] leading-none font-semibold text-ink">
                        {count}
                      </p>
                      <p className="mt-1 truncate text-[8.5px] font-medium tracking-wide text-muted uppercase">
                        {t(COLLECTION_LABELS[name] ?? name)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  {t(
                    "Les compteurs de collections sont visibles une fois connecté à votre espace de travail.",
                  )}
                </p>
              ),
            )}
            {t(
              health.features && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge
                    tone={
                      health.features.payments.enabled ? "success" : "neutral"
                    }
                  >
                    {t("Stripe")}
                    {t(health.features.payments.enabled ? "actif" : "inactif")}
                  </Badge>
                  <Badge
                    tone={health.features.ai.enabled ? "success" : "neutral"}
                  >
                    {t("Gemini")}
                    {t(health.features.ai.enabled ? "actif" : "inactif")}
                  </Badge>
                </div>
              ),
            )}
          </div>
        ) : (
          <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[10.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            <p className="font-semibold">{t("Backend injoignable")}</p>
            <p className="mt-0.5">
              {t("Démarrez MongoDB avec")}
              <code className="font-mono">
                {t("docker compose up -d mongo")}
              </code>
              {t(", puis vérifiez.")}
            </p>
            {t(
              error && (
                <p className="mt-1 text-[9.5px] text-amber-800/70">
                  {t(error)}
                </p>
              ),
            )}
          </div>
        ),
      )}

      {t(
        !user && !authLoading && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50/70 px-3 py-2.5 ring-1 ring-brand-100">
            <p className="text-[10.5px] leading-relaxed text-brand-900">
              {t(
                "Connectez-vous pour lire les compteurs, restaurer ou envoyer un snapshot.",
              )}
            </p>
            <Link
              href="/login"
              className="rounded-lg bg-brand-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white transition hover:bg-brand-800"
            >
              {t("Se connecter")}
            </Link>
          </div>
        ),
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          icon="refresh"
          onClick={handleRefresh}
          disabled={checking || busy !== null}
        >
          {t("Vérifier")}
        </Button>
        <Button
          size="sm"
          variant="primary"
          icon="cloud"
          onClick={handlePush}
          disabled={!health || busy !== null || !canPush}
        >
          {t(busy === "push" ? "Envoi…" : "Envoyer vers MongoDB")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon="download"
          onClick={handlePull}
          disabled={!health || busy !== null || !canPull}
        >
          {t(busy === "pull" ? "Restauration…" : "Restaurer depuis MongoDB")}
        </Button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted">
        {t(
          "« Envoyer » remplace le snapshot serveur par la base locale (administrateurs uniquement). « Restaurer » remplace la base locale par le dernier snapshot MongoDB de votre espace. Exportez les modifications locales avant de restaurer en cas de conflit. La synchronisation automatique conserve les conflits en attente.",
        )}
      </p>
    </Card>
  );
}
