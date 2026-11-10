"use client";

import { getLocale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { getLanguage } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, Input } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { useOnline } from "@/components/pwa";
import { setUmrahValue, useDatabase } from "@/lib/store";
import {
  GUIDE_STEPS,
  GUIDE_TOPICS,
  matchGuideTopic,
  type GuideTopic,
  type UmrahResources,
} from "@/lib/umrah-guide";

export function UmrahGuide() {
  useLanguage();
  const db = useDatabase();
  const online = useOnline();
  const { user } = useAuth();
  const stage = Math.min(3, Math.max(0, Number(db.umrah?.stage) || 0));
  const step = GUIDE_STEPS[stage];
  const count = Math.min(
    7,
    Math.max(0, Number(db.umrah?.[`count:${step.id}`]) || 0),
  );
  const [question, setQuestion] = useState("");
  const [topic, setTopic] = useState<GuideTopic>("parcours");
  const [answer, setAnswer] = useState<string>(GUIDE_TOPICS.parcours.answer);
  const [source, setSource] = useState("Guide local · disponible hors ligne");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  function ask(next: GuideTopic) {
    generation.current++;
    setBusy(false);
    setTopic(next);
    setAnswer(GUIDE_TOPICS[next].answer);
    setSource("Guide local · disponible hors ligne");
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const matched = matchGuideTopic(question);
    if (matched) ask(matched);
    else {
      generation.current++;
      setBusy(false);
      setAnswer(
        "Je peux vous accompagner sur les étapes, les compteurs, les documents, la météo et Médine. Choisissez un thème ci-dessous. Pour une situation religieuse personnelle, adressez-vous à votre accompagnateur.",
      );
      setSource("Guide local · thème non reconnu");
    }
    setQuestion("");
  }
  async function enrich() {
    const requestId = ++generation.current;
    setBusy(true);
    try {
      const response = await fetch("/api/umrah/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, language: getLanguage() }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (requestId !== generation.current) return;
      setAnswer(data.answer);
      setSource(
        data.source === "gemini"
          ? "Gemini · explication du guide"
          : "Guide local · IA indisponible ou non configurée",
      );
    } catch {
      if (requestId === generation.current)
        setSource("Guide local · service IA indisponible");
    } finally {
      if (requestId === generation.current) setBusy(false);
    }
  }
  const completed = GUIDE_STEPS.filter(
    (item) => db.umrah?.[`done:${item.id}`] === "true",
  ).length;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1.2fr_1fr]">
      <Card className="overflow-hidden">
        <div className="border-b border-line p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-widest text-brand-700 uppercase">
                {t("Un pas après l’autre")}
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">
                {t("Votre guide des rites")}
              </h2>
            </div>
            <Badge tone="brand">{t(completed)}/4 étapes</Badge>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {GUIDE_STEPS.map((item, i) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setUmrahValue("stage", String(i))}
                aria-current={i === stage ? "step" : undefined}
                className={`rounded-xl border px-1 py-3 text-[11px] font-semibold transition ${i === stage ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-canvas text-muted"}`}
              >
                {t(
                  db.umrah?.[`done:${item.id}`] === "true"
                    ? "✓ "
                    : `${i + 1}. `,
                )}
                {t(["Ihram", "Tawaf", "Sa‘i", "Clôture"][i])}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] text-muted">
              {t("ÉTAPE 0")}
              {t(stage + 1)} · {t(step.place)}
            </span>
            <span
              lang="ar"
              dir="rtl"
              className="font-serif text-3xl text-brand-700"
            >
              {t(step.arabic)}
            </span>
          </div>
          <h3 className="mt-4 text-2xl font-semibold tracking-tight">
            {t(step.title)}
          </h3>
          <p className="mt-3 text-sm leading-7 text-ink-soft">
            {t(step.summary)}
          </p>
          <ul className="mt-4 space-y-2">
            {step.tips.map((tip) => (
              <li key={tip} className="flex gap-2 text-xs leading-6 text-muted">
                <Icon
                  name="check-circle"
                  size={14}
                  className="mt-1 shrink-0 text-brand-600"
                />
                {t(tip)}
              </li>
            ))}
          </ul>
          {t(
            step.count && (
              <div className="my-5 rounded-2xl bg-sand p-5 text-center">
                <p className="text-[10px] font-semibold tracking-widest text-muted uppercase">
                  {t(
                    step.id === "tawaf"
                      ? "Tours accomplis"
                      : "Trajets accomplis",
                  )}
                </p>
                <div className="mt-4 flex items-center justify-center gap-7">
                  <button
                    type="button"
                    aria-label={t("Retirer un tour ou trajet")}
                    disabled={count === 0}
                    onClick={() =>
                      setUmrahValue(`count:${step.id}`, String(count - 1))
                    }
                    className="grid size-11 place-items-center rounded-full border border-line bg-white text-xl disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="text-5xl font-medium tabular-nums text-brand-900">
                    {count}
                    <span className="ml-1 text-lg text-muted">/ 7</span>
                  </span>
                  <button
                    type="button"
                    aria-label={t("Ajouter un tour ou trajet")}
                    disabled={count === 7}
                    onClick={() =>
                      setUmrahValue(`count:${step.id}`, String(count + 1))
                    }
                    className="grid size-11 place-items-center rounded-full bg-brand-700 text-xl text-white disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
                <p className="mt-3 text-[11px] text-muted">
                  {t(
                    step.id === "sai"
                      ? count === 7
                        ? "Septième trajet terminé à Marwa."
                        : `Prochain trajet : ${count % 2 === 0 ? "Safa → Marwa" : "Marwa → Safa"}`
                      : count === 7
                        ? "Sept tours enregistrés."
                        : "Ajoutez un tour au retour à votre point de départ.",
                  )}
                </p>
              </div>
            ),
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button
              size="sm"
              icon="check"
              disabled={step.count && count < 7}
              onClick={() => {
                setUmrahValue(
                  `done:${step.id}`,
                  db.umrah?.[`done:${step.id}`] === "true" ? "false" : "true",
                );
              }}
            >
              {t(
                db.umrah?.[`done:${step.id}`] === "true"
                  ? "Marquer à refaire"
                  : "Étape terminée",
              )}
            </Button>
            {t(
              stage < 3 && (
                <Button
                  size="sm"
                  variant="outline"
                  iconRight="arrow-right"
                  onClick={() => setUmrahValue("stage", String(stage + 1))}
                >
                  {t("Étape suivante")}
                </Button>
              ),
            )}
          </div>
          <p className="mt-5 text-[10px] leading-5 text-muted">
            {t(
              "Progression enregistrée sur cet appareil et synchronisée avec votre espace. Repères pratiques adaptés du",
            )}{" "}
            <a
              className="underline"
              href="https://umrah.nusuk.sa/Journey"
              target="_blank"
              rel="noreferrer"
            >
              {t("guide officiel Nusuk")}
            </a>
            . Pour les cas personnels, consultez votre accompagnateur.
          </p>
        </div>
      </Card>
      <Card className="p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-brand-700 text-sun">
            <Icon name="sparkles" size={23} />
          </span>
          <div>
            <h2 className="text-base font-semibold">
              {t("Salam, je suis votre guide.")}
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              {t("Des repères pour préparer et vivre votre Omra.")}
            </p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-brand-50 p-4" aria-live="polite">
          <p className="text-[10px] font-semibold text-brand-700">
            {t(source)}
          </p>
          <h3 className="mt-2 text-sm font-semibold">
            {t(GUIDE_TOPICS[topic].title)}
          </h3>
          <p className="mt-2 whitespace-pre-line text-xs leading-6 text-ink-soft">
            {t(answer)}
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(GUIDE_TOPICS) as GuideTopic[]).map((key) => (
            <button
              type="button"
              key={key}
              onClick={() => ask(key)}
              className={`rounded-full border px-3 py-2 text-[10px] ${topic === key ? "border-brand-600 bg-brand-50 text-brand-800" : "border-line text-muted"}`}
            >
              {t(
                {
                  parcours: "Les étapes",
                  ihram: "Ihram",
                  tawaf: "Tawaf",
                  sai: "Sa‘i",
                  documents: "Documents",
                  meteo: "Ma journée",
                  medine: "Médine",
                  invocation: "Lecture",
                }[key],
              )}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-5 flex gap-2">
          <Input
            aria-label={t("Question au guide virtuel")}
            placeholder={t("Ex. Comment compter le sa‘i ?")}
            value={question}
            maxLength={500}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Button
            type="submit"
            icon="send"
            aria-label={t("Poser la question")}
            disabled={!question.trim()}
          />
        </form>
        <div className="mt-4 border-t border-line pt-4">
          <Button
            size="sm"
            variant="outline"
            icon="sparkles"
            disabled={!online || !user || busy}
            onClick={() => void enrich()}
          >
            {t(busy ? "Explication en cours…" : "Expliquer avec l’IA")}
          </Button>
          <p className="mt-2 text-[10px] leading-5 text-muted">
            {t(
              !online
                ? "Hors ligne : le guide local reste disponible."
                : !user
                  ? "Connectez-vous pour utiliser l’IA facultative."
                  : "Gemini facultatif. Seul le thème choisi est transmis, jamais votre texte ni vos dossiers.",
            )}
          </p>
        </div>
      </Card>
    </div>
  );
}

const RESOURCE_KEY = "voyapro:umrah-resources:v1";
export function UmrahResourcesPanel() {
  useLanguage();
  const online = useOnline();
  const [data, setData] = useState<UmrahResources | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      let saved: UmrahResources | null = null;
      try {
        saved = JSON.parse(
          localStorage.getItem(RESOURCE_KEY) ?? "null",
        ) as UmrahResources | null;
      } catch {
        /* empty */
      }
      if (!active) return;
      if (saved) setData(saved);
      if (!online) return;
      setLoading(true);
      try {
        const response = await fetch("/api/umrah/resources", {
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error();
        const fresh = (await response.json()) as UmrahResources;
        if (!active) return;
        // Preserve the original timestamps when retaining older source data.
        const next = { ...fresh, verse: fresh.verse ?? saved?.verse ?? null };
        if (!fresh.weather.length && saved?.weather.length) {
          next.weather = saved.weather;
          next.fetchedAt = saved.fetchedAt;
        }
        setData(next);
        setError(
          fresh.unavailable.length
            ? `Sources indisponibles : ${fresh.unavailable.join(", ")}.`
            : "",
        );
        try {
          localStorage.setItem(RESOURCE_KEY, JSON.stringify(next));
        } catch {
          /* memory still works */
        }
      } catch {
        if (active)
          setError(
            "Actualisation indisponible. Les dernières données enregistrées restent affichées.",
          );
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [online, retry]);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          {t("Les conditions de votre séjour")}
        </h2>
        <Button
          size="sm"
          variant="outline"
          icon="refresh"
          disabled={!online || loading}
          onClick={() => setRetry((x) => x + 1)}
        >
          {t(loading ? "Actualisation…" : "Actualiser")}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {data?.weather.map((city) => (
          <Card key={city.city} className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{t(city.city)}</h3>
              <Icon name="globe" size={18} className="text-brand-600" />
            </div>
            <p className="mt-3 text-4xl font-medium tracking-tight">
              {Math.round(city.temperature)}°
              <span className="ml-2 text-xs text-muted">
                {t("ressenti")}
                {Math.round(city.apparent)}°C
              </span>
            </p>
            <p className="mt-2 text-[10px] text-muted">
              {t(online ? "Dernière mesure" : "Mesure enregistrée")} :{" "}
              {city.time.replace("T", " à ")}
              {t("· Arabie saoudite")}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {city.days.map((day) => (
                <div
                  key={day.date}
                  className="rounded-xl bg-canvas p-2 text-center"
                >
                  <p className="text-[10px] text-muted">
                    {day.date.slice(8)}/{day.date.slice(5, 7)}
                  </p>
                  <p className="mt-1 text-xs font-semibold">
                    {Math.round(day.max)}°{" "}
                    <span className="font-normal text-muted">
                      {Math.round(day.min)}°
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {t(
        !data?.weather.length && (
          <Card className="p-5 text-xs leading-6 text-muted">
            {t(
              loading
                ? "Chargement des prévisions…"
                : "Aucune météo enregistrée. Connectez cet appareil une fois pour récupérer les prévisions de La Mecque et Médine.",
            )}
          </Card>
        ),
      )}
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{t("Un temps pour la lecture")}</h2>
          <Badge tone="brand">2:201</Badge>
        </div>
        {t(
          data?.verse ? (
            <>
              <p
                lang="ar"
                dir="rtl"
                className="mt-5 text-right font-serif text-2xl leading-[2.1] text-brand-900"
              >
                {t(data.verse.arabic)}
              </p>
              <p className="mt-4 text-xs leading-7 text-ink-soft">
                {t(getLanguage() === "en"
                  ? (data.verse.english ?? data.verse.french)
                  : data.verse.french)}
              </p>
              <p className="mt-4 text-[10px] text-muted">
                {t(getLanguage() === "en" && data.verse.english
                  ? "Quran · Al-Baqarah 2:201 · Sahih International"
                  : data.verse.reference)}
              </p>
            </>
          ) : (
            <p className="mt-4 text-xs leading-6 text-muted">
              {t(
                "Le texte et la traduction seront enregistrés lors du premier chargement réussi d’Al Quran Cloud. Votre guide des rites reste disponible.",
              )}
            </p>
          ),
        )}
      </Card>
      {t(
        error && (
          <p role="status" className="text-xs text-muted">
            {t(error)}
          </p>
        ),
      )}
      <p className="text-[10px] leading-5 text-muted">
        {t(
          data &&
            `Enregistré le ${new Date(data.fetchedAt).toLocaleString(getLocale())}. `,
        )}
        {t("Sources :")}{" "}
        <a
          href="https://open-meteo.com"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          {t("Open-Meteo")}
        </a>{" "}
        {t("(CC BY 4.0, usage gratuit non commercial) ·")}{" "}
        <a
          href="https://alquran.cloud"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          {t("Al Quran Cloud")}
        </a>
        . Les prévisions datées ne se renouvellent pas sans réseau.
      </p>
    </div>
  );
}

interface JournalEntry {
  date: string;
  time: string;
  city: string;
  title: string;
}
export function UmrahJournal() {
  useLanguage();
  const db = useDatabase();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [city, setCity] = useState("La Mecque");
  const [title, setTitle] = useState("");
  const entries = Object.entries(db.umrah ?? {})
    .flatMap(([key, value]) => {
      if (!key.startsWith("journal:") || !value) return [];
      try {
        const row = JSON.parse(value) as JournalEntry;
        return typeof row.title === "string" && typeof row.date === "string"
          ? [{ ...row, id: key }]
          : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  function add(event: FormEvent) {
    event.preventDefault();
    if (!date || !title.trim()) return;
    setUmrahValue(
      `journal:${crypto.randomUUID()}`,
      JSON.stringify({ date, time, city, title: title.trim() }),
    );
    setTitle("");
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[.9fr_1.1fr]">
      <Card className="p-5">
        <h2 className="text-lg font-semibold">{t("Mon carnet de voyage")}</h2>
        <p className="mt-2 text-xs leading-6 text-muted">
          {t(
            "Transferts, visites, rendez-vous : votre programme reste disponible sans connexion.",
          )}
        </p>
        <form onSubmit={add} className="mt-5 space-y-4">
          <label className="block text-xs font-medium">
            {t("Date")}
            <Input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium">
              {t("Heure locale")}
              <Input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1.5"
              />
            </label>
            <label className="text-xs font-medium">
              {t("Ville")}
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-2 text-xs"
              >
                <option>{t("La Mecque")}</option>
                <option>{t("Médine")}</option>
                <option>{t("Djeddah")}</option>
                <option>{t("Tunis")}</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium">
            {t("Programme")}
            <Input
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("Ex. Transfert vers Médine, hall de l’hôtel")}
              className="mt-1.5"
            />
          </label>
          <Button type="submit" icon="plus">
            {t("Ajouter au programme")}
          </Button>
        </form>
      </Card>
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{t("Votre itinéraire")}</h2>
          <Button
            size="sm"
            variant="ghost"
            icon="printer"
            onClick={() => window.print()}
          >
            {t("Imprimer")}
          </Button>
        </div>
        {t(
          !entries.length && (
            <p className="mt-6 rounded-xl bg-canvas p-5 text-xs leading-6 text-muted">
              {t(
                "Votre programme commence ici. Ajoutez une étape pour la retrouver pendant votre séjour.",
              )}
            </p>
          ),
        )}
        <ol className="mt-4 space-y-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start gap-3 rounded-xl border border-line p-3"
            >
              <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                <Icon name="map-pin" size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] text-muted">
                  {t(entry.date)} · {t(entry.time)} · {t(entry.city)}
                </p>
                <p className="mt-1 break-words text-xs font-semibold leading-6">
                  {t(entry.title)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUmrahValue(entry.id, "")}
                aria-label={`Supprimer ${entry.title}`}
                className="p-2 text-muted hover:text-coral"
              >
                <Icon name="trash" size={14} />
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[10px] text-muted">
          {t("Les horaires sont saisis dans l’heure locale de chaque ville.")}
        </p>
      </Card>
    </div>
  );
}

export function UmrahDiscover() {
  useLanguage();
  const places = [
    {
      title: "Masjid al-Haram",
      city: "La Mecque",
      lat: 21.4225,
      lng: 39.8262,
      text: "Le repère de votre parcours. Notez votre porte d’accès et votre lieu de rendez-vous avant de rejoindre le groupe.",
    },
    {
      title: "Safa & Marwa",
      city: "La Mecque",
      lat: 21.4239,
      lng: 39.8275,
      text: "Retrouvez les panneaux indiquant le départ et l’arrivée du sa‘i. Votre compteur dans le guide fonctionne sans réseau.",
    },
    {
      title: "La Mosquée du Prophète",
      city: "Médine",
      lat: 24.4672,
      lng: 39.6111,
      text: "Une visite distincte des rites de l’Omra. Pour la Rawdah, consultez les créneaux et les modalités officielles dans Nusuk.",
    },
    {
      title: "Mosquée Quba",
      city: "Médine",
      lat: 24.4392,
      lng: 39.6173,
      text: "Préparez votre visite avec votre accompagnateur et ajoutez le transfert à votre carnet. Les horaires et accès se vérifient sur place.",
    },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">
          {t("Des repères pour votre séjour")}
        </h2>
        <p className="mt-2 text-xs text-muted">
          {t(
            "Les fiches restent accessibles hors ligne. Les cartes et portails externes nécessitent une connexion.",
          )}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {places.map((place, i) => (
          <Card key={place.title} className="p-5">
            <div className="flex items-center justify-between">
              <Badge tone="brand">{t(place.city)}</Badge>
              <span className="text-3xl font-light text-brand-200">
                0{t(i + 1)}
              </span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">{t(place.title)}</h3>
            <p className="mt-2 text-xs leading-6 text-muted">{t(place.text)}</p>
            <p className="mt-3 font-mono text-[10px] text-muted">
              {place.lat.toFixed(4)}° N · {place.lng.toFixed(4)}° E
            </p>
            <a
              href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=17/${place.lat}/${place.lng}`}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-brand-700"
            >
              {t("Voir sur OpenStreetMap")}
              <Icon name="arrow-up-right" size={14} />
            </a>
          </Card>
        ))}
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-4 bg-brand-50! p-5">
        <div>
          <h3 className="text-sm font-semibold">
            {t("Votre lien avec les services officiels")}
          </h3>
          <p className="mt-1 text-xs leading-6 text-muted">
            {t(
              "Permis, Rawdah et conditions de voyage : retrouvez les informations actuelles auprès de Nusuk.",
            )}
          </p>
        </div>
        <a
          href="https://www.nusuk.sa/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-xs font-semibold text-brand-700"
        >
          {t("Ouvrir Nusuk")}
          <Icon name="arrow-up-right" size={15} />
        </a>
      </Card>
    </div>
  );
}
