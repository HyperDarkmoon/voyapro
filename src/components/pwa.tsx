"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./icons";
import { Badge, Button, Card, InfoRow, cn, useToast } from "./ui";
import { asRoute } from "./ui";
import { pendingSyncCount, resetDemoData, subscribeToConnectivity, useDatabase, hydrateStore } from "@/lib/store";

/* ------------------------------------------------------------------ */
/* Connectivity                                                        */
/* ------------------------------------------------------------------ */

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function Bootstrap() {
  useEffect(() => {
    hydrateStore();
    const unsubscribe = subscribeToConnectivity();
    return unsubscribe;
  }, []);
  return null;
}

/** Registers the service worker once at app startup, on every route. */
export function PwaRuntime() {
  useServiceWorker();
  return null;
}

export function OfflineBanner() {
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);

  if (online && pending === 0) return null;

  return (
    <div
      role="status"
      className={cn(
        "no-print mb-4 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[12px] font-medium",
        online ? "bg-sky-50 text-sky-800 ring-1 ring-sky-100" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200",
      )}
    >
      <Icon name={online ? "cloud" : "wifi-off"} size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 leading-snug">
        {online
          ? `Synchronisation de ${pending} modification${pending > 1 ? "s" : ""} locale${pending > 1 ? "s" : ""}…`
          : "Mode hors ligne : l’application reste utilisable, vos modifications sont stockées sur cet appareil."}
      </span>
      {!online && (
        <Link
          href="/offline"
          className="shrink-0 rounded-lg bg-white/70 px-2.5 py-1 text-[10.5px] font-semibold text-amber-900 ring-1 ring-amber-900/10 transition hover:bg-white"
        >
          Détails
        </Link>
      )}
      {!online && pending > 0 && <Badge tone="warning">{pending} en attente</Badge>}
    </div>
  );
}

export function SyncChip() {
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10.5px] font-semibold",
        online ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-700",
      )}
      title={online ? "Connecté — données synchronisées" : `${pending} modification(s) en attente`}
    >
      <Icon name={online ? "cloud" : "cloud-off"} size={12} />
      {online ? "En ligne" : "Hors ligne"}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Service worker                                                      */
/* ------------------------------------------------------------------ */

type SwState = "unsupported" | "dev" | "registering" | "ready" | "update";

export function useServiceWorker() {
  const [state, setState] = useState<SwState>(() => {
    if (typeof window === "undefined") return "registering";
    if (!("serviceWorker" in navigator)) return "unsupported";
    if (process.env.NODE_ENV !== "production") return "dev";
    return "registering";
  });
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        registrationRef.current = reg;
        setRegistration(reg);
        setState(reg.waiting ? "update" : "ready");
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) setState("update");
          });
        });
        if (navigator.serviceWorker.controller) void reg.update();
      })
      .catch(() => setState("unsupported"));

    const onControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const applyUpdate = async () => {
    const reg = registrationRef.current ?? registration;
    const waiting = reg?.waiting;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
    window.location.reload();
  };

  return { state, applyUpdate, registration };
}

export async function clearPwaCaches() {
  if (typeof caches === "undefined") return;
  const keys = await caches.keys();
  await Promise.all(keys.map((key) => caches.delete(key)));
}

/* ------------------------------------------------------------------ */
/* Install                                                             */
/* ------------------------------------------------------------------ */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function useInstall() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches,
  );
  const [ios] = useState(
    () => typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent),
  );

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setPromptEvent(null);
    return choice.outcome === "accepted";
  };

  return { canInstall: Boolean(promptEvent), installed, ios, install };
}

export function InstallCard({ compact = false }: { compact?: boolean }) {
  const { canInstall, installed, ios, install } = useInstall();
  const toast = useToast();

  if (installed) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-[12.5px] font-medium text-brand-800 ring-1 ring-brand-100">
        <Icon name="check-circle" size={18} />
        VoyaPro est installée sur cet appareil.
      </div>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={async () => {
          if (canInstall) {
            const accepted = await install();
            if (accepted) toast("VoyaPro a été installée.");
          } else {
            toast("Utilisez le menu du navigateur → « Installer l’application ».", "info");
          }
        }}
        className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-line transition active:scale-[0.99]"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <Icon name="download" size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink">Installer VoyaPro</span>
          <span className="block text-[11px] text-muted">Accès plein écran, même hors connexion</span>
        </span>
        <Icon name="chevron-right" size={16} className="text-muted" />
      </button>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon name="download" size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-ink">Installer VoyaPro</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
            Ajoutez l’application à votre écran d’accueil pour un usage plein écran, y compris sans réseau.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              icon="download"
              onClick={async () => {
                if (canInstall) {
                  const accepted = await install();
                  toast(accepted ? "Installation lancée." : "Installation annulée.", accepted ? "success" : "info");
                } else {
                  toast(
                    ios
                      ? "Sur iPhone : Partager → « Sur l’écran d’accueil »."
                      : "Menu du navigateur → « Installer VoyaPro ».",
                    "info",
                  );
                }
              }}
            >
              {canInstall ? "Installer" : "Comment installer ?"}
            </Button>
            <Link
              href={asRoute("/settings#pwa")}
              className="inline-flex h-9 items-center rounded-xl px-3 text-[12.5px] font-semibold text-ink-soft ring-1 ring-line"
            >
              Statut PWA
            </Link>
          </div>
          {ios && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-muted">
              <Icon name="info" size={13} className="mt-0.5 shrink-0" />
              Sur iOS, l’installation se fait via le bouton Partager de Safari, puis « Sur l’écran d’accueil ».
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* PWA / offline settings                                              */
/* ------------------------------------------------------------------ */

export function PwaPanel() {
  const { state, applyUpdate } = useServiceWorker();
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);
  const toast = useToast();
  const [standalone] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches,
  );
  const [cacheVersion, setCacheVersion] = useState("—");

  useEffect(() => {
    if (typeof caches !== "undefined") {
      caches.keys().then((keys) => setCacheVersion(keys.find((key) => key.includes("voyapro")) ?? "aucun cache"));
    }
  }, []);

  const swLabel =
    state === "ready"
      ? "Actif"
      : state === "update"
        ? "Mise à jour disponible"
        : state === "dev"
          ? "Inactif en développement"
          : state === "unsupported"
            ? "Non supporté"
            : "Enregistrement…";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Réseau</p>
          <div className="mt-2 flex items-center gap-2">
            <span className={cn("size-2 rounded-full", online ? "bg-emerald-500" : "bg-amber-500")} />
            <p className="text-[14px] font-semibold text-ink">{online ? "En ligne" : "Hors ligne"}</p>
          </div>
          <p className="mt-1 text-[11px] text-muted">{pending} modification(s) en file de synchronisation</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Affichage</p>
          <div className="mt-2 flex items-center gap-2">
            <span className={cn("size-2 rounded-full", standalone ? "bg-emerald-500" : "bg-sky-500")} />
            <p className="text-[14px] font-semibold text-ink">{standalone ? "Application installée" : "Navigateur"}</p>
          </div>
          <p className="mt-1 text-[11px] text-muted">{standalone ? "Mode standalone" : "Installation possible"}</p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-ink">Service worker</p>
          <Badge tone={state === "ready" ? "success" : state === "update" ? "warning" : "neutral"} dot>
            {swLabel}
          </Badge>
        </div>
        <InfoRow label="Cache applicatif" value={<span className="text-[11.5px]">{cacheVersion}</span>} icon="cloud" />
        <InfoRow label="Stratégie" value="App shell + network-first" icon="refresh" />
        <InfoRow label="Données" value="Stockage local (localStorage)" icon="lock" />
        {state === "update" && (
          <Button className="mt-2 w-full" size="sm" icon="refresh" onClick={applyUpdate}>
            Appliquer la mise à jour
          </Button>
        )}
        {state === "dev" && (
          <p className="mt-2 rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
            Le service worker est désactivé en mode développement pour ne pas perturber le HMR. Lancez{" "}
            <code className="font-mono text-[10.5px] text-ink">npm run build &amp;&amp; npm start</code> pour tester le mode
            hors ligne.
          </p>
        )}
      </Card>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          icon="refresh"
          onClick={async () => {
            await clearPwaCaches();
            toast("Cache vidé. Rechargement…", "info");
            window.setTimeout(() => window.location.reload(), 600);
          }}
        >
          Vider le cache
        </Button>
        <Button
          variant="outline"
          icon="trash"
          onClick={() => {
            if (window.confirm("Réinitialiser la démo ? Toutes les modifications locales seront perdues.")) {
              resetDemoData();
              toast("Données de démonstration restaurées.");
            }
          }}
        >
          Réinitialiser la démo
        </Button>
      </div>

      <Card className="p-4">
        <p className="text-[13px] font-semibold text-ink">Journal de synchronisation</p>
        <p className="mt-0.5 mb-3 text-[11px] text-muted">
          Chaque écriture est journalisée localement, puis marquée synchronisée au retour du réseau.
        </p>
        {db.outbox.length === 0 ? (
          <p className="rounded-xl bg-canvas px-3 py-3 text-[11.5px] text-muted">Aucune opération pour le moment.</p>
        ) : (
          <ul className="space-y-2">
            {db.outbox.slice(0, 6).map((item) => (
              <li key={item.id} className="flex items-center gap-2.5 text-[11.5px]">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full",
                    item.synced ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600",
                  )}
                >
                  <Icon name={item.synced ? "check" : "clock"} size={12} />
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{item.label}</span>
                <span className="shrink-0 text-[10px] text-muted">
                  {new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.at))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
