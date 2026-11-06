"use client";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Icon } from "./icons";
import { Badge, Button, Card, InfoRow, Sheet, cn, useToast } from "./ui";
import { asRoute } from "./ui";
import {
  pendingSyncCount,
  resetDemoData,
  subscribeToConnectivity,
  useDatabase,
  hydrateStore,
  getSyncError,
  subscribeStore,
} from "@/lib/store";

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
  useLanguage();
  useEffect(() => {
    hydrateStore();
    const unsubscribe = subscribeToConnectivity();
    return unsubscribe;
  }, []);
  return null;
}

/** Registers the service worker once at app startup, on every route. */
export function PwaRuntime() {
  useLanguage();
  useServiceWorker();
  useEffect(() => {
    const navigateOffline = (event: MouseEvent) => {
      if (
        navigator.onLine ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element)?.closest?.("a");
      if (!link || link.target === "_blank" || link.hasAttribute("download"))
        return;
      const url = new URL(link.href, location.href);
      if (
        url.origin !== location.origin ||
        (url.pathname === location.pathname && url.hash)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      location.assign(url.href);
    };
    document.addEventListener("click", navigateOffline, true);
    return () => document.removeEventListener("click", navigateOffline, true);
  }, []);
  return null;
}

export function OfflineBanner() {
  useLanguage();
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);
  const syncError = useSyncExternalStore(
    subscribeStore,
    getSyncError,
    () => "",
  );

  if (online && pending === 0) return null;

  return (
    <div
      role="status"
      className={cn(
        "no-print mb-4 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[12px] font-medium",
        online
          ? "bg-sky-50 text-sky-800 ring-1 ring-sky-100"
          : "bg-amber-50 text-amber-900 ring-1 ring-amber-200",
      )}
    >
      <Icon
        name={online ? "cloud" : "wifi-off"}
        size={16}
        className="shrink-0"
      />
      <span className="min-w-0 flex-1 leading-snug">
        {t(
          online
            ? syncError ||
                `${pending} modification(s) en attente · envoi automatique avec une session active.`
            : "Mode hors ligne : l’application reste utilisable, vos modifications sont stockées sur cet appareil.",
        )}
      </span>
      {t(
        !online && (
          <Link
            href="/offline"
            className="shrink-0 rounded-lg bg-white/70 px-2.5 py-1 text-[10.5px] font-semibold text-amber-900 ring-1 ring-amber-900/10 transition hover:bg-white"
          >
            {t("Détails")}
          </Link>
        ),
      )}
      {t(
        !online && pending > 0 && (
          <Badge tone="warning">
            {t(pending)}
            {t(" en attente")}
          </Badge>
        ),
      )}
    </div>
  );
}

export function SyncChip() {
  useLanguage();
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10.5px] font-semibold",
        online ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-700",
      )}
      title={
        online
          ? "Connecté — données synchronisées"
          : `${pending} modification(s) en attente`
      }
    >
      <Icon name={online ? "cloud" : "cloud-off"} size={12} />
      {t(online ? "En ligne" : "Hors ligne")}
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
  const [registration, setRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator))
      return;
    if (process.env.NODE_ENV !== "production") return;

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        registrationRef.current = reg;
        setRegistration(reg);
        setState(reg.waiting ? "update" : reg.active ? "ready" : "registering");
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            )
              setState("update");
            if (worker.state === "activated") setState("ready");
            if (worker.state === "redundant" && !reg.active)
              setState("unsupported");
          });
        });
        if (navigator.serviceWorker.controller) void reg.update();
      })
      .catch(() => setState("unsupported"));

    const onControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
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

type InstallState = {
  /** A `beforeinstallprompt` event is armed: the native install dialog can open. */
  canInstall: boolean;
  /** The app is already running as an installed window. */
  installed: boolean;
};

declare global {
  interface Window {
    /**
     * Set by the pre-hydration script in the root layout, then kept up to date by
     * the listener below. Storing it on `window` is what makes an event that
     * fires before React mounts (or before this chunk is evaluated) recoverable.
     */
    __voyaproInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const SERVER_INSTALL_STATE: InstallState = {
  canInstall: false,
  installed: false,
};

let installState: InstallState = SERVER_INSTALL_STATE;
let installWatching = false;
const installListeners = new Set<() => void>();

function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function publishInstallState() {
  if (typeof window === "undefined") return;
  const next: InstallState = {
    canInstall: Boolean(window.__voyaproInstallPrompt),
    installed: isStandaloneDisplay(),
  };
  if (
    next.canInstall === installState.canInstall &&
    next.installed === installState.installed
  )
    return;
  installState = next;
  for (const listener of installListeners) listener();
}

function onBeforeInstallPrompt(event: Event) {
  // Keep the event so a later click can replay the browser's install dialog.
  event.preventDefault();
  window.__voyaproInstallPrompt = event as BeforeInstallPromptEvent;
  publishInstallState();
}

function onAppInstalled() {
  window.__voyaproInstallPrompt = null;
  publishInstallState();
}

function watchInstall() {
  if (installWatching || typeof window === "undefined") return;
  installWatching = true;
  // Pick up an event captured by the inline script before hydration.
  publishInstallState();
  window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  window.addEventListener("appinstalled", onAppInstalled);
  window
    .matchMedia("(display-mode: standalone)")
    .addEventListener("change", publishInstallState);
  window.addEventListener("pageshow", publishInstallState);
}

if (typeof window !== "undefined") watchInstall();

function subscribeInstall(listener: () => void) {
  watchInstall();
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

type InstallOutcome = "accepted" | "dismissed" | "unavailable";

export function useInstall() {
  const state = useSyncExternalStore(
    subscribeInstall,
    () => installState,
    () => SERVER_INSTALL_STATE,
  );
  const [pending, setPending] = useState(false);
  const [helpRequested, setHelpRequested] = useState(false);
  const helpOpen = helpRequested && !state.installed;

  const requestInstall = useCallback(async (): Promise<InstallOutcome> => {
    const event =
      typeof window === "undefined" ? null : window.__voyaproInstallPrompt;
    if (!event) return "unavailable";

    setPending(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      window.__voyaproInstallPrompt = null;
      publishInstallState();
      return choice.outcome;
    } catch {
      // Chrome throws if the prompt was already used or is no longer allowed.
      window.__voyaproInstallPrompt = null;
      publishInstallState();
      return "unavailable";
    } finally {
      setPending(false);
    }
  }, []);

  return {
    ...state,
    pending,
    requestInstall,
    helpOpen,
    openHelp: () => setHelpRequested(true),
    closeHelp: () => setHelpRequested(false),
  };
}

type InstallPlatform = { ios: boolean; android: boolean; firefox: boolean };

const SERVER_PLATFORM: InstallPlatform = {
  ios: false,
  android: false,
  firefox: false,
};
let platformState: InstallPlatform | null = null;

function readPlatform(): InstallPlatform {
  if (typeof navigator === "undefined") return SERVER_PLATFORM;
  if (!platformState) {
    const ua = navigator.userAgent;
    platformState = {
      ios:
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
      android: /Android/i.test(ua),
      firefox: /Firefox|FxiOS/i.test(ua),
    };
  }
  return platformState;
}

function subscribePlatform() {
  return () => {};
}

function useInstallPlatform(): InstallPlatform {
  return useSyncExternalStore(
    subscribePlatform,
    readPlatform,
    () => SERVER_PLATFORM,
  );
}

function InstallSteps({
  steps,
}: {
  steps: Array<{ title: string; detail?: string }>;
}) {
  useLanguage();
  return (
    <ol className="space-y-2">
      {steps.map((step, index) => (
        <li
          key={step.title}
          className="flex items-start gap-3 rounded-2xl bg-canvas px-3.5 py-3"
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[11px] font-semibold text-ink-soft ring-1 ring-line">
            {t(index + 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-semibold text-ink">
              {t(step.title)}
            </span>
            {t(
              step.detail && (
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                  {t(step.detail)}
                </span>
              ),
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function InstallHelpSheet({
  open,
  onClose,
  canInstall,
  pending,
  onInstall,
}: {
  open: boolean;
  onClose: () => void;
  canInstall: boolean;
  pending: boolean;
  onInstall: () => void;
}) {
  useLanguage();
  const { ios, android, firefox } = useInstallPlatform();
  const dev = process.env.NODE_ENV !== "production";

  const steps = ios
    ? [
        {
          title: "Ouvrez VoyaPro dans Safari",
          detail:
            "Sur iPhone et iPad, seul Safari peut installer une application web.",
        },
        {
          title: "Touchez le bouton Partager",
          detail:
            "Le carré avec une flèche vers le haut, dans la barre du bas.",
        },
        {
          title: "Choisissez « Sur l’écran d’accueil »",
          detail: "Puis « Ajouter » : VoyaPro apparaît comme une application.",
        },
      ]
    : android
      ? firefox
        ? [
            {
              title: "Ouvrez le menu de Firefox",
              detail:
                "Les trois points ⋮, puis « Installer » (ou « Ajouter à l’écran d’accueil »).",
            },
            {
              title: "Confirmez l’ajout",
              detail:
                "Selon la version de Firefox, VoyaPro s’ouvre en plein écran ou dans un onglet Firefox.",
            },
            {
              title: "Pour la version complète, utilisez Chrome",
              detail:
                "Chrome sur Android installe VoyaPro dans sa propre fenêtre, avec le mode hors ligne.",
            },
          ]
        : [
            {
              title: "Ouvrez le menu du navigateur",
              detail: "Les trois points ⋮ en haut à droite de Chrome.",
            },
            {
              title: "Choisissez « Installer l’application »",
              detail:
                "Sur certains appareils : « Ajouter à l’écran d’accueil ».",
            },
            {
              title: "Confirmez l’installation",
              detail:
                "VoyaPro s’ouvre alors en plein écran, sans barre d’adresse.",
            },
          ]
      : firefox
        ? [
            {
              title: "Firefox n’affiche pas l’invite d’installation",
              detail:
                "L’API utilisée par ce bouton est propre à Chrome et Edge : Firefox ne peut pas ouvrir la même fenêtre d’installation.",
            },
            {
              title: "Sur Windows, activez les applications web",
              detail:
                "Selon la version : about:preferences#experimental → « Add sites to your taskbar », puis redémarrez Firefox. Un bouton « Ajouter à la barre des tâches » apparaît dans la barre d’adresse.",
            },
            {
              title: "Sinon, ouvrez VoyaPro dans Chrome, Edge ou Safari",
              detail:
                "Vous obtiendrez la vraie fenêtre autonome et le fonctionnement hors ligne complet.",
            },
          ]
        : [
            {
              title: "Ouvrez le menu du navigateur",
              detail:
                "Les trois points ⋮ de Chrome ou Edge, ou le menu de Safari.",
            },
            {
              title: "Choisissez « Installer VoyaPro »",
              detail:
                "L’entrée peut aussi s’appeler « Installer la page en tant qu’application ».",
            },
            {
              title: "Confirmez l’installation",
              detail:
                "Un raccourci est ajouté au bureau et VoyaPro s’ouvre dans sa propre fenêtre.",
            },
          ];

  const targetLabel = ios
    ? "Sur iPhone / iPad"
    : android
      ? firefox
        ? "Sur Firefox Android"
        : "Sur Android"
      : firefox
        ? "Sur Firefox (ordinateur)"
        : "Sur ordinateur";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Installer VoyaPro")}
      description={t(
        "VoyaPro s’installe depuis le navigateur : pas de boutique, pas de fichier à télécharger.",
      )}
      footer={
        canInstall ? (
          <Button
            className="w-full"
            icon="download"
            disabled={pending}
            onClick={onInstall}
          >
            {t(pending ? "Ouverture…" : "Installer maintenant")}
          </Button>
        ) : (
          <Button className="w-full" variant="outline" onClick={onClose}>
            {t("Compris")}
          </Button>
        )
      }
    >
      <div className="space-y-3 pb-1">
        {t(
          dev && (
            <div className="rounded-2xl bg-amber-50 px-3.5 py-3 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
              <p className="flex items-center gap-1.5 font-semibold">
                <Icon name="info" size={14} />
                {t("Mode développement")}
              </p>
              <p className="mt-1">
                {t("L’installation exige le service worker, désactivé avec")}
                <code className="font-mono">{t("npm run dev")}</code>. Lancez la
                version de production, puis rouvrez cette page :
              </p>
              <code className="mt-1.5 block rounded-lg bg-white/70 px-2 py-1.5 font-mono text-[10.5px]">
                {t("npm run build &amp;&amp; npm start")}
              </code>
            </div>
          ),
        )}

        {t(
          canInstall && (
            <div className="flex items-center gap-2 rounded-2xl bg-brand-50 px-3.5 py-2.5 text-[11.5px] font-medium text-brand-800 ring-1 ring-brand-100">
              <Icon name="check-circle" size={15} />
              {t(
                "Votre navigateur est prêt : appuyez sur « Installer maintenant ».",
              )}
            </div>
          ),
        )}

        <div>
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
            {t(targetLabel)}
          </p>
          <InstallSteps steps={steps} />
        </div>

        <div className="rounded-2xl bg-canvas px-3.5 py-3">
          <p className="text-[11.5px] font-semibold text-ink">
            {t("Bon à savoir")}
          </p>
          <ul className="mt-1.5 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li className="flex gap-1.5">
              <Icon name="shield" size={13} className="mt-0.5 shrink-0" />
              {t(
                "L’installation ajoute un raccourci : elle ne modifie ni vos données ni vos accès.",
              )}
            </li>
            <li className="flex gap-1.5">
              <Icon name="globe" size={13} className="mt-0.5 shrink-0" />
              {t("Elle est disponible en HTTPS ou sur")}
              <code className="font-mono text-[10.5px]">{t("localhost")}</code>.
            </li>
            <li className="flex gap-1.5">
              <Icon name="refresh" size={13} className="mt-0.5 shrink-0" />
              {t(
                "Si aucune option n’apparaît, rechargez la page après connexion, puis réessayez.",
              )}
            </li>
          </ul>
        </div>
      </div>
    </Sheet>
  );
}

export function InstallCard({ compact = false }: { compact?: boolean }) {
  useLanguage();
  const {
    canInstall,
    installed,
    pending,
    requestInstall,
    helpOpen,
    openHelp,
    closeHelp,
  } = useInstall();
  const toast = useToast();

  const startInstall = async () => {
    if (!canInstall) {
      openHelp();
      return;
    }
    const outcome = await requestInstall();
    if (outcome === "accepted")
      toast(
        "Installation lancée : VoyaPro s’ouvre dans sa propre fenêtre.",
        "success",
      );
    else if (outcome === "dismissed") toast("Installation annulée.", "info");
    else openHelp();
  };

  if (installed) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-[12.5px] font-medium text-brand-800 ring-1 ring-brand-100">
        <Icon name="check-circle" size={18} />
        {t("VoyaPro est installée sur cet appareil.")}
      </div>
    );
  }

  const help = (
    <InstallHelpSheet
      open={helpOpen}
      onClose={closeHelp}
      canInstall={canInstall}
      pending={pending}
      onInstall={startInstall}
    />
  );

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => void startInstall()}
          className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-line transition active:scale-[0.99]"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name="download" size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-ink">
              {t("Installer VoyaPro")}
            </span>
            <span className="block text-[11px] text-muted">
              {t(
                canInstall
                  ? "Prête à installer — un appui suffit"
                  : "Plein écran, même hors connexion",
              )}
            </span>
          </span>
          <Icon name="chevron-right" size={16} className="text-muted" />
        </button>
        {t(help)}
      </>
    );
  }

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex items-start gap-3 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <Icon name="download" size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[14px] font-semibold text-ink">
                {t("Installer VoyaPro")}
              </p>
              {t(
                canInstall && (
                  <Badge tone="success" dot>
                    {t("Prête")}
                  </Badge>
                ),
              )}
            </div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
              {t(
                "Ajoutez l’application à votre écran d’accueil pour un usage plein écran, y compris sans réseau.",
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                icon="download"
                disabled={pending}
                onClick={() => void startInstall()}
              >
                {t(
                  canInstall
                    ? pending
                      ? "Ouverture…"
                      : "Installer maintenant"
                    : "Comment installer ?",
                )}
              </Button>
              <Link
                href={asRoute("/settings#pwa")}
                className="inline-flex h-9 items-center rounded-xl px-3 text-[12.5px] font-semibold text-ink-soft ring-1 ring-line"
              >
                {t("Statut PWA")}
              </Link>
            </div>
          </div>
        </div>
      </Card>
      {t(help)}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* PWA / offline settings                                              */
/* ------------------------------------------------------------------ */

export function PwaPanel() {
  useLanguage();
  const { state, applyUpdate } = useServiceWorker();
  const online = useOnline();
  const db = useDatabase();
  const pending = pendingSyncCount(db);
  const toast = useToast();
  const [standalone] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(display-mode: standalone)").matches,
  );
  const [cacheVersion, setCacheVersion] = useState("—");

  useEffect(() => {
    if (typeof caches !== "undefined") {
      caches
        .keys()
        .then((keys) =>
          setCacheVersion(
            keys.find((key) => key.includes("voyapro")) ?? "aucun cache",
          ),
        );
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
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            {t("Réseau")}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                online ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            <p className="text-[14px] font-semibold text-ink">
              {t(online ? "En ligne" : "Hors ligne")}
            </p>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {t(pending)}
            {t(" modification(s) en file de synchronisation")}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            {t("Affichage")}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                standalone ? "bg-emerald-500" : "bg-sky-500",
              )}
            />
            <p className="text-[14px] font-semibold text-ink">
              {t(standalone ? "Application installée" : "Navigateur")}
            </p>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {t(standalone ? "Mode standalone" : "Installation possible")}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-ink">
            {t("Service worker")}
          </p>
          <Badge
            tone={
              state === "ready"
                ? "success"
                : state === "update"
                  ? "warning"
                  : "neutral"
            }
            dot
          >
            {t(swLabel)}
          </Badge>
        </div>
        <InfoRow
          label={t("Cache applicatif")}
          value={<span className="text-[11.5px]">{t(cacheVersion)}</span>}
          icon="cloud"
        />
        <InfoRow
          label={t("Stratégie")}
          value="App shell + network-first"
          icon="refresh"
        />
        <InfoRow
          label={t("Données")}
          value="Stockage local (localStorage)"
          icon="lock"
        />
        {t(
          state === "update" && (
            <Button
              className="mt-2 w-full"
              size="sm"
              icon="refresh"
              onClick={applyUpdate}
            >
              {t("Appliquer la mise à jour")}
            </Button>
          ),
        )}
        {t(
          state === "dev" && (
            <p className="mt-2 rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
              {t(
                "Le service worker est désactivé en mode développement pour ne pas perturber le HMR. Lancez",
              )}{" "}
              <code className="font-mono text-[10.5px] text-ink">
                {t("npm run build &amp;&amp; npm start")}
              </code>
              {t("pour tester le mode hors ligne.")}
            </p>
          ),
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
          {t("Vider le cache")}
        </Button>
        <Button
          variant="outline"
          icon="trash"
          onClick={() => {
            if (
              window.confirm(
                t(
                  "Réinitialiser la démo ? Toutes les modifications locales seront perdues.",
                ),
              )
            ) {
              resetDemoData();
              toast("Données de démonstration restaurées.");
            }
          }}
        >
          {t("Réinitialiser la démo")}
        </Button>
      </div>

      <Card className="p-4">
        <p className="text-[13px] font-semibold text-ink">
          {t("Journal de synchronisation")}
        </p>
        <p className="mt-0.5 mb-3 text-[11px] text-muted">
          {t(
            "Chaque écriture reste en attente jusqu’à confirmation du serveur. Les tentatives reprennent au retour du réseau et pendant l’utilisation de l’application.",
          )}
        </p>
        {t(
          db.outbox.length === 0 ? (
            <p className="rounded-xl bg-canvas px-3 py-3 text-[11.5px] text-muted">
              {t("Aucune opération pour le moment.")}
            </p>
          ) : (
            <ul className="space-y-2">
              {db.outbox.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2.5 text-[11.5px]"
                >
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full",
                      item.synced
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-amber-50 text-amber-600",
                    )}
                  >
                    <Icon name={item.synced ? "check" : "clock"} size={12} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink-soft">
                    {t(item.label)}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted">
                    {new Intl.DateTimeFormat(getLocale(), {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(item.at))}
                  </span>
                </li>
              ))}
            </ul>
          ),
        )}
      </Card>
    </div>
  );
}
