"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, useToast } from "@/components/ui";
import { fetchBackendHealth, pullDatabase, pushDatabase, type BackendHealth } from "@/lib/api";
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
  const db = useDatabase();
  const toast = useToast();
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchBackendHealth();
      setHealth(next);
      setError(null);
    } catch (cause) {
      setHealth(null);
      setError(cause instanceof Error ? cause.message : "Backend indisponible.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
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
        setError(cause instanceof Error ? cause.message : "Backend indisponible.");
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setChecking(true);
    await refresh();
  };

  const handlePush = async () => {
    if (!health) return;
    if (!window.confirm("Envoyer les données locales vers MongoDB ? La version du serveur sera remplacée.")) {
      return;
    }
    setBusy("push");
    try {
      const result = await pushDatabase(db);
      const total = Object.values(result.counts).reduce((sum, count) => sum + count, 0);
      toast(`Snapshot envoyé vers MongoDB (${total} enregistrements).`);
      await refresh();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Envoi impossible.", "danger");
    } finally {
      setBusy(null);
    }
  };

  const handlePull = async () => {
    if (!health) return;
    if (
      !window.confirm(
        "Remplacer les données locales par la dernière version MongoDB ? Les modifications locales non envoyées seront perdues.",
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
      toast(cause instanceof Error ? cause.message : "Restauration impossible.", "danger");
    } finally {
      setBusy(null);
    }
  };

  const total = health
    ? Object.values(health.collections).reduce((sum, count) => sum + count, 0)
    : 0;

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name="database" size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-ink">Backend MongoDB</h2>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
              API Next.js + MongoDB. Le stockage local reste la référence ; la synchronisation est explicite.
            </p>
          </div>
        </div>
        {checking ? (
          <Badge tone="neutral" dot>
            Vérification
          </Badge>
        ) : health ? (
          <Badge tone="success" dot>
            Connecté
          </Badge>
        ) : (
          <Badge tone="danger" dot>
            Hors ligne
          </Badge>
        )}
      </div>

      {checking ? (
        <div className="mt-3 h-[74px] animate-pulse rounded-xl bg-canvas" />
      ) : health ? (
        <div className="mt-3 rounded-xl bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold tracking-wide text-muted uppercase">
              Base <span className="font-mono text-ink-soft">{health.db}</span>
            </p>
            <p className="text-[10px] text-muted">{total} enregistrements</p>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {Object.entries(health.collections).map(([name, count]) => (
              <div key={name} className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-line">
                <p className="tabular text-[15px] leading-none font-semibold text-ink">{count}</p>
                <p className="mt-1 truncate text-[8.5px] font-medium tracking-wide text-muted uppercase">
                  {COLLECTION_LABELS[name] ?? name}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[10.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
          <p className="font-semibold">Backend injoignable</p>
          <p className="mt-0.5">
            Démarrez MongoDB avec <code className="font-mono">docker compose up -d mongo</code>, puis vérifiez.
          </p>
          {error && <p className="mt-1 text-[9.5px] text-amber-800/70">{error}</p>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          icon="refresh"
          onClick={handleRefresh}
          disabled={checking || busy !== null}
        >
          Vérifier
        </Button>
        <Button
          size="sm"
          variant="primary"
          icon="cloud"
          onClick={handlePush}
          disabled={!health || busy !== null}
        >
          {busy === "push" ? "Envoi…" : "Envoyer vers MongoDB"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon="download"
          onClick={handlePull}
          disabled={!health || busy !== null}
        >
          {busy === "pull" ? "Restauration…" : "Restaurer depuis MongoDB"}
        </Button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted">
        « Envoyer » remplace le snapshot serveur par la base locale. « Restaurer » remplace la base locale par
        le dernier snapshot MongoDB. Aucun échange automatique tant que vous n’avez pas cliqué.
      </p>
    </Card>
  );
}
