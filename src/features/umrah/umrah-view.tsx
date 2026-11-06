"use client";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { UmrahRegistrations } from "./umrah-registrations";
import {
  UmrahGuide,
  UmrahResourcesPanel,
  UmrahJournal,
  UmrahDiscover,
} from "./umrah-studio";
import { offlineCityTimes } from "@/lib/prayer-offline";
import { setUmrahValue, useDatabase } from "@/lib/store";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  PageHeader,
  Progress,
  SectionHeading,
  Skeleton,
  cn,
  useToast,
} from "@/components/ui";
import { fetchUmrahTimes } from "@/lib/api";
import {
  CHECKLIST_GROUPS,
  PRAYERS,
  UMRAH_CACHE_KEY,
  clockInZone,
  hijriToday,
  nextPrayer,
  parseChecklist,
  qiblaBearing,
  readChecklistSnapshot,
  type CityTimes,
  type UmrahTimesPayload,
} from "@/lib/umrah";

const TUNIS = { lat: 36.8065, lng: 10.1815, label: "Tunis" };
const NO_SUBSCRIPTION = () => () => {};
const CLIENT_SNAPSHOT = () => true;
const SERVER_SNAPSHOT = () => false;

/** True after hydration, false during SSR and the hydration render. */
function useMounted(): boolean {
  return useSyncExternalStore(
    NO_SUBSCRIPTION,
    CLIENT_SNAPSHOT,
    SERVER_SNAPSHOT,
  );
}

function readCache(): UmrahTimesPayload | null {
  try {
    const raw = window.localStorage.getItem(UMRAH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UmrahTimesPayload;
    if (!parsed?.cities?.makkah?.timings || !parsed?.cities?.madinah?.timings)
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(payload: UmrahTimesPayload) {
  try {
    window.localStorage.setItem(UMRAH_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Storage disabled or full: the screen keeps working from memory.
  }
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getLocale(), {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function PrayerCard({
  city,
  estimated = false,
}: {
  city: CityTimes;
  estimated?: boolean;
}) {
  useLanguage();
  const clock = clockInZone(city.timezone, new Date());
  const next = nextPrayer(city.timings, clock);

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[13.5px] font-semibold text-ink">
            {t(city.label)}
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {t(city.hijri.label)}
          </p>
        </div>
        <Badge tone="brand" dot>
          {t(estimated ? "Estimation locale" : "Heure locale")}
        </Badge>
      </div>

      <ul className="mt-3 divide-y divide-line/70">
        {PRAYERS.map((prayer) => {
          const active = next?.key === prayer.key && !next.tomorrow;
          return (
            <li
              key={prayer.key}
              className="flex items-center justify-between gap-2 py-1.5"
            >
              <span
                className={cn(
                  "text-[12.5px]",
                  active ? "font-semibold text-brand-800" : "text-ink-soft",
                )}
              >
                {t(prayer.label)}
                <span className="ml-1.5 text-[9.5px] font-normal text-muted">
                  {prayer.note}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                {t(
                  active && (
                    <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[9px] font-semibold text-brand-700">
                      {t("À venir")}
                    </span>
                  ),
                )}
                <span
                  className={cn(
                    "text-[13px] font-semibold tabular-nums",
                    active ? "text-brand-700" : "text-ink",
                  )}
                >
                  {t(city.timings[prayer.key])}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-2.5 flex items-center gap-1.5 border-t border-line/70 pt-2.5 text-[10px] text-muted">
        <Icon name="clock" size={11} />
        {t("Lever")}
        {t(city.timings.sunrise)}
        {t(
          next &&
            ` · ${next.label}${next.tomorrow ? " demain" : ""} à ${next.at}`,
        )}
      </p>
    </Card>
  );
}

function QiblaCard({
  bearing,
  label,
  geo,
  onLocate,
}: {
  bearing: number;
  label: string;
  geo: "idle" | "pending" | "error";
  onLocate: () => void;
}) {
  useLanguage();
  const degrees = Math.round(bearing);
  return (
    <Card className="p-4">
      <SectionHeading
        title={t("Qibla")}
        hint={`${label} · ${degrees}° depuis le nord`}
      />
      <div className="flex items-center gap-4">
        <svg
          viewBox="0 0 120 120"
          className="size-[108px] shrink-0"
          role="img"
          aria-label={`Qibla à ${degrees} degrés`}
        >
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="#f8faf8"
            stroke="#e3e8e3"
            strokeWidth="1.5"
          />
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke="#eef1ec"
            strokeWidth="1"
          />
          {Array.from({ length: 12 }).map((_, index) => {
            const angle = (index * 30 * Math.PI) / 180;
            const inner = index % 3 === 0 ? 48 : 50;
            // Rounded coordinates keep server and client markup identical.
            const x1 = Number((60 + Math.sin(angle) * inner).toFixed(3));
            const y1 = Number((60 - Math.cos(angle) * inner).toFixed(3));
            const x2 = Number((60 + Math.sin(angle) * 54).toFixed(3));
            const y2 = Number((60 - Math.cos(angle) * 54).toFixed(3));
            return (
              <line
                key={index}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={index % 3 === 0 ? "#0a6659" : "#c9d6d0"}
                strokeWidth={index % 3 === 0 ? 2 : 1}
                strokeLinecap="round"
              />
            );
          })}
          <text
            x="60"
            y="12"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill="#0a6659"
          >
            N
          </text>
          <g transform={`rotate(${bearing} 60 60)`}>
            <path
              d="M60 64V30"
              stroke="#0a6659"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path d="M60 22l-5.5 11h11z" fill="#0a6659" />
            <path d="M60 96l-4.5-9h9z" fill="#ef7059" opacity="0.75" />
            <path
              d="M60 88V74"
              stroke="#ef7059"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.75"
            />
          </g>
          <circle cx="60" cy="60" r="4" fill="#0a6659" />
          <circle cx="60" cy="60" r="1.6" fill="#ffffff" />
        </svg>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11px] leading-relaxed text-muted">
            {t(
              "Orientez le nord du téléphone vers le haut, puis alignez l’aiguille verte.",
            )}
          </p>
          <Button
            size="sm"
            variant="outline"
            icon="map-pin"
            onClick={onLocate}
            disabled={geo === "pending"}
          >
            {t(geo === "pending" ? "Localisation…" : "Utiliser ma position")}
          </Button>
          {t(
            geo === "error" && (
              <p className="text-[10px] leading-snug text-coral">
                {t("Position refusée : calcul depuis Tunis.")}
              </p>
            ),
          )}
        </div>
      </div>
    </Card>
  );
}

function ChecklistCard({
  checks,
  onToggle,
}: {
  checks: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  useLanguage();
  const total = CHECKLIST_GROUPS.reduce(
    (sum, group) => sum + group.items.length,
    0,
  );
  const done = CHECKLIST_GROUPS.reduce(
    (sum, group) => sum + group.items.filter((item) => checks[item.id]).length,
    0,
  );

  return (
    <Card className="p-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
            {t("Checklist du pèlerin")}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {t("Enregistrée sur cet appareil.")}
          </p>
        </div>
        <span className="mb-0.5 text-[11px] font-semibold text-brand-700">
          {t(done)}/{t(total)}
        </span>
      </div>
      <Progress value={total === 0 ? 0 : done / total} className="mt-2.5" />

      {CHECKLIST_GROUPS.map((group) => {
        const groupDone = group.items.filter((item) => checks[item.id]).length;
        return (
          <div key={group.id} className="mt-4 first-of-type:mt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-ink">
                {t(group.title)}
              </p>
              <span className="text-[10px] text-muted">
                {t(groupDone)}/{t(group.items.length)}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-muted">{t(group.hint)}</p>
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const checked = Boolean(checks[item.id]);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={checked}
                      onClick={() => onToggle(item.id)}
                      className="flex w-full items-start gap-2 rounded-xl px-1.5 py-1.5 text-left transition hover:bg-ink/[0.03]"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md ring-1 transition",
                          checked
                            ? "bg-brand-700 text-white ring-brand-700"
                            : "bg-white text-transparent ring-line",
                        )}
                      >
                        <Icon name="check" size={12} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block text-[12px] font-medium",
                            checked ? "text-muted line-through" : "text-ink",
                          )}
                        >
                          {t(item.label)}
                        </span>
                        <span className="block text-[10px] leading-snug text-muted">
                          {t(item.hint)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </Card>
  );
}

export function UmrahView() {
  useLanguage();
  const toast = useToast();
  const db = useDatabase();
  const [tab, setTab] = useState("dossiers");
  const mounted = useMounted();
  const [payload, setPayload] = useState<UmrahTimesPayload | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState(TUNIS);
  const [geo, setGeo] = useState<"idle" | "pending" | "error">("idle");

  const checklistRaw = db.umrah?.checklist ?? "{}";
  useEffect(() => {
    const legacy = readChecklistSnapshot();
    if (!db.umrah?.checklist && legacy !== "{}")
      setUmrahValue("checklist", legacy);
  }, [db.umrah?.checklist]);
  const checks = useMemo(() => parseChecklist(checklistRaw), [checklistRaw]);

  useEffect(() => {
    let cancelled = false;
    // The cached payload is applied on a microtask, then refreshed in the background.
    Promise.resolve()
      .then(() => {
        if (cancelled) return null;
        const cached = readCache();
        if (cached) {
          setPayload(cached);
          setFromCache(true);
          setLoading(false);
        }
        return fetchUmrahTimes();
      })
      .then((fresh) => {
        if (cancelled || !fresh) return;
        setPayload(fresh);
        setFromCache(false);
        setLoading(false);
        writeCache(fresh);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Les horaires sont indisponibles hors ligne.",
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function refresh() {
    setLoading(true);
    setError(null);
    fetchUmrahTimes()
      .then((fresh) => {
        setPayload(fresh);
        setFromCache(false);
        writeCache(fresh);
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error
            ? cause.message
            : "Les horaires sont indisponibles hors ligne.",
        );
      })
      .finally(() => setLoading(false));
  }

  const today = mounted ? new Date() : null;

  function toggle(id: string) {
    setUmrahValue(
      "checklist",
      JSON.stringify({ ...checks, [id]: !checks[id] }),
    );
  }

  function locate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast(
        "La géolocalisation n’est pas disponible sur cet appareil.",
        "danger",
      );
      return;
    }
    setGeo("pending");
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({
          lat: result.coords.latitude,
          lng: result.coords.longitude,
          label: "Ma position",
        });
        setGeo("idle");
      },
      () => {
        setGeo("error");
        toast("Position indisponible : qibla calculée depuis Tunis.", "danger");
      },
      { timeout: 8_000, maximumAge: 60_000 },
    );
  }

  const hijri = today ? hijriToday(today) : null;
  const gregorian = today
    ? new Intl.DateTimeFormat(getLocale(), {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(today)
    : "Date du jour";
  const bearing = qiblaBearing(position.lat, position.lng);
  const todayInSaudi = (date: Date) =>
    date.toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  const freshTimes =
    payload &&
    today &&
    todayInSaudi(new Date(payload.fetchedAt)) === todayInSaudi(today);
  const displayCities = freshTimes
    ? payload.cities
    : today
      ? {
          makkah: offlineCityTimes("makkah", today),
          madinah: offlineCityTimes("madinah", today),
        }
      : null;

  return (
    <div className="animate-rise space-y-5">
      <PageHeader
        eyebrow={t("Omra")}
        title={t("Voyager avec le cœur")}
        subtitle={t(
          "Votre compagnon d’Omra. Préparez le départ, suivez les rites et retrouvez vos repères à chaque étape.",
        )}
        action={<Badge tone="brand">{t("Makkah · Médine")}</Badge>}
      />

      <div className="relative isolate overflow-hidden rounded-3xl bg-brand-950 p-6 text-white sm:p-8">
        <Image
          unoptimized
          src="/images/makkah.jpg"
          alt={t("La Kaaba et les pèlerins à La Mecque")}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 1100px"
          className="-z-20 object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-brand-950/95 via-brand-950/70 to-brand-950/10" />
        <p className="text-[10px] font-semibold tracking-[.22em] text-sun uppercase">
          {t("Une intention. Un chemin.")}
        </p>
        <h2 className="mt-4 max-w-sm text-3xl leading-tight font-medium tracking-tight sm:text-4xl">
          {t("Chaque étape,")}
          <br />
          {t("en toute sérénité.")}
        </h2>
        <p className="mt-4 max-w-sm text-xs leading-6 text-white/75">
          {t(
            "Un guide dans votre poche, des repères à vos côtés. Votre progression reste avec vous, même hors ligne.",
          )}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Badge tone="brand">{t(hijri ?? "Calendrier Hijri")}</Badge>
          <span className="rounded-full bg-white/15 px-3 py-1 text-[10px] text-white/80">
            {t("La Mecque · Médine")}
          </span>
        </div>
      </div>
      <div
        role="tablist"
        aria-label={t("Espace Omra")}
        className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1.5"
      >
        {[
          ["dossiers", "Dossiers agence"],
          ["guide", "Guide virtuel"],
          ["preparation", "Préparation"],
          ["carnet", "Mon carnet"],
          ["decouvrir", "Découvrir"],
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            role="tab"
            aria-selected={tab === id}
            aria-controls={`umrah-panel-${id}`}
            id={`umrah-tab-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onKeyDown={(event) => {
              const ids = [
                "dossiers",
                "guide",
                "preparation",
                "carnet",
                "decouvrir",
              ];
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                const next =
                  ids[
                    (ids.indexOf(id) + (event.key === "ArrowRight" ? 1 : 4)) % 5
                  ];
                setTab(next);
                document.getElementById(`umrah-tab-${next}`)?.focus();
              }
            }}
            onClick={() => setTab(id)}
            className={`flex-1 whitespace-nowrap rounded-xl px-4 py-3 text-xs font-semibold transition ${tab === id ? "bg-brand-700 text-white shadow-sm" : "text-muted hover:bg-canvas"}`}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`umrah-panel-${tab}`}
        aria-labelledby={`umrah-tab-${tab}`}
      >
        {t(tab === "dossiers" && <UmrahRegistrations />)}
        {t(tab === "guide" && <UmrahGuide />)}
        {t(tab === "carnet" && <UmrahJournal />)}
        {t(tab === "decouvrir" && <UmrahDiscover />)}
        {t(
          tab === "preparation" && (
            <div className="space-y-4">
              <Card className="cover-sea relative overflow-hidden p-5 text-white">
                <Icon
                  name="moon"
                  size={150}
                  className="pointer-events-none absolute -top-8 -right-6 text-white/10"
                />
                <div className="relative">
                  <p className="text-[9.5px] font-semibold tracking-[0.18em] text-white/55 uppercase">
                    {t("Calendrier Umm al-Qura")}
                  </p>
                  <p className="mt-1.5 text-[24px] leading-tight font-semibold tracking-[-0.03em] sm:text-[28px]">
                    {t(hijri ?? "…")}
                  </p>
                  <p className="mt-1 text-[11.5px] text-white/65 capitalize">
                    {t(gregorian)}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-white/70">
                    <span className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15">
                      {t("Horaires locaux · UTC+3")}
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15">
                      {t("Méthode Umm al-Qura")}
                    </span>
                    {t(
                      payload && (
                        <span>
                          {t(fromCache ? "Cache du" : "Actualisé le")}{" "}
                          {new Date(payload.fetchedAt).toLocaleDateString(
                            getLocale(),
                          )}{" "}
                          à {timeLabel(payload.fetchedAt)}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              </Card>

              {t(
                error && !payload && (
                  <Card className="flex items-start gap-3 p-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600">
                      <Icon name="alert" size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold text-ink">
                        {t("Horaires indisponibles")}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                        {t(error)}
                        {t(
                          "Vérifiez la connexion, puis réessayez. La qibla et le calendrier Hijri restent calculés sur l’appareil.",
                        )}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        icon="refresh"
                        className="mt-2.5"
                        onClick={() => refresh()}
                        disabled={loading}
                      >
                        {t("Réessayer")}
                      </Button>
                    </div>
                  </Card>
                ),
              )}

              {t(
                !displayCities && loading && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Skeleton className="h-56 rounded-2xl" />
                    <Skeleton className="h-56 rounded-2xl" />
                  </div>
                ),
              )}

              {t(
                displayCities && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PrayerCard
                      city={displayCities.makkah}
                      estimated={!freshTimes}
                    />
                    <PrayerCard
                      city={displayCities.madinah}
                      estimated={!freshTimes}
                    />
                  </div>
                ),
              )}

              {t(
                !freshTimes && (
                  <p className="rounded-xl bg-amber-50 p-3 text-[11px] leading-6 text-amber-900">
                    {t(
                      "Horaires indicatifs calculés sur cet appareil pour aujourd’hui (Fajr 18,5°, Asr standard, Isha 90 min / 120 min en Ramadan). Confirmez les horaires auprès de la mosquée locale. Les anciennes données API ne sont pas présentées comme celles du jour.",
                    )}
                  </p>
                ),
              )}
              <UmrahResourcesPanel />
              <div className="grid gap-3 lg:grid-cols-[0.85fr_1.15fr]">
                <div className="space-y-3">
                  <QiblaCard
                    bearing={bearing}
                    label={position.label}
                    geo={geo}
                    onLocate={locate}
                  />
                  <Card className="flex items-start gap-2.5 p-3.5">
                    <Icon
                      name="info"
                      size={15}
                      className="mt-0.5 shrink-0 text-brand-700"
                    />
                    <p className="text-[10.5px] leading-relaxed text-muted">
                      {t(
                        "Le visa saoudien et les permis Nusuk ne disposent pas d’API publique : ils restent à demander sur les portails officiels. VoyaPro suit leur statut, sans les automatiser.",
                      )}
                    </p>
                  </Card>
                </div>
                <ChecklistCard checks={checks} onToggle={toggle} />
              </div>

              {t(
                error && payload && (
                  <p className="px-1 text-[10px] text-coral">
                    {t("Actualisation impossible (")}
                    {t(error)}
                    {t(") : les horaires en cache restent affichés.")}
                  </p>
                ),
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-muted">
                <p>
                  {t(
                    "Source : Aladhan (horaires de prière) · calculs Hijri et qibla effectués sur l’appareil.",
                  )}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="refresh"
                  onClick={() => refresh()}
                  disabled={loading}
                >
                  {t(loading ? "Actualisation…" : "Actualiser")}
                </Button>
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
