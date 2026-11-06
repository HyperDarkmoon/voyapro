"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  LinkButton,
  Money,
  PageHeader,
  PageSkeleton,
  Progress,
  Select,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import {
  assistantAnswer,
  businessInsights,
  cancellationRisk,
  occupancyForecast,
  recommendPrice,
  revenueForecast,
  type AssistantAnswer,
} from "@/lib/ai";
import { getLanguage } from "@/lib/locale";
import { useAuth } from "@/components/auth-provider";
import { askCopilot } from "@/lib/api";
import {
  umrahWorkspaceAnswer,
  type UmrahConversation,
} from "@/lib/umrah-copilot";
import { useOnline } from "@/components/pwa";
import { clientName, isBookingActive } from "@/lib/domain";
import { formatMoney, formatPercent } from "@/lib/format";
import { saveHotel, useDatabase, useStoreReady } from "@/lib/store";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  bullets: string[];
  source?: "gemini" | "local" | "workspace";
  links?: { href: string; label: string }[];
}

const WELCOME: Message = {
  id: 1,
  role: "assistant",
  text: "Bonjour, je suis Voya — votre copilote. Je réponds d’abord avec les calculs locaux, et je m’appuie sur Gemini quand le serveur est configuré.",
  bullets: [
    "Posez-moi une question sur votre activité : revenus, occupation, impayés, risques…",
    "Je propose aussi un tarif par hôtel et des prévisions à 7 et 30 jours.",
    "L’IA reçoit votre question après masquage des identifiants connus et des agrégats. N’incluez pas d’informations personnelles dans vos questions.",
  ],
  source: "local",
};

export function AssistantView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const online = useOnline();
  const { user } = useAuth();
  const [provider, setProvider] = useState<
    "checking" | "configured" | "off" | "unreachable"
  >("checking");
  const [fallbackReason, setFallbackReason] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/ai/status", { signal: AbortSignal.timeout(5000) })
      .then((response) => response.json())
      .then((data) => {
        if (active) setProvider(data.configured ? "configured" : "off");
      })
      .catch(() => {
        if (active) setProvider("unreachable");
      });
    return () => {
      active = false;
    };
  }, []);
  const toast = useToast();
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([
    "Qui sont nos clients Omra et leurs statuts ?",
    "Chiffre d’affaires du mois",
    "Taux d’occupation",
    "Réservations à confirmer",
    "Factures impayées",
    "Prix conseillé",
  ]);
  const [hotelId, setHotelId] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const umrahConversation = useRef<UmrahConversation | null>(null);

  const activeHotels = useMemo(
    () => db.hotels.filter((hotel) => hotel.status === "active"),
    [db.hotels],
  );
  const selectedHotelId = hotelId || activeHotels[0]?.id || "";
  const advice = selectedHotelId ? recommendPrice(db, selectedHotelId) : null;
  const selectedHotel = db.hotels.find((hotel) => hotel.id === selectedHotelId);

  const forecast = useMemo(() => occupancyForecast(db, undefined, 7), [db]);
  const revenue = useMemo(() => revenueForecast(db), [db]);
  const insights = useMemo(() => businessInsights(db), [db]);
  const risks = useMemo(
    () =>
      db.bookings
        .filter((booking) => ["pending", "confirmed"].includes(booking.status))
        .map((booking) => ({ booking, risk: cancellationRisk(db, booking) }))
        .sort((a, b) => b.risk.score - a.risk.score)
        .slice(0, 3),
    [db],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, pending]);

  if (!ready) return <PageSkeleton />;

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || pending) return;
    setInput("");
    setMessages((current) => [
      ...current,
      { id: Date.now(), role: "user", text: trimmed, bullets: [] },
    ]);
    setPending(true);

    let answer: AssistantAnswer;
    let source: "gemini" | "local" | "workspace" = "local";
    const workspace = umrahWorkspaceAnswer(
      db,
      trimmed,
      umrahConversation.current,
    );
    umrahConversation.current = workspace?.context ?? null;

    setFallbackReason("");
    if (workspace) {
      answer = workspace;
      source = "workspace";
    } else if (online && user) {
      try {
        answer = await askCopilot(trimmed, db, getLanguage());
        source = "gemini";
      } catch (cause) {
        setFallbackReason(
          cause instanceof Error ? cause.message : "Gemini indisponible.",
        );
        // Gemini unavailable (not configured, rate-limited, no session):
        // keep the copilot usable with the on-device heuristics.
        answer = assistantAnswer(db, trimmed);
      }
    } else {
      setFallbackReason(
        !online
          ? "Hors ligne : réponse calculée sur cet appareil."
          : "Connectez-vous pour utiliser Gemini. Le calcul local reste disponible.",
      );
      answer = assistantAnswer(db, trimmed);
    }

    setMessages((current) => [
      ...current,
      {
        id: Date.now() + 1,
        role: "assistant",
        text: answer.text,
        bullets: answer.bullets,
        source,
        links: workspace?.links,
      },
    ]);
    setSuggestions(answer.chips);
    setPending(false);
  };

  const applyPrice = () => {
    if (!advice || !selectedHotel) return;
    const result = saveHotel(
      {
        name: selectedHotel.name,
        city: selectedHotel.city,
        country: selectedHotel.country,
        address: selectedHotel.address,
        stars: selectedHotel.stars,
        description: selectedHotel.description,
        amenities: selectedHotel.amenities,
        basePrice: advice.recommendedPrice,
        roomsTotal: selectedHotel.roomsTotal,
        rating: selectedHotel.rating,
        status: selectedHotel.status,
        tone: selectedHotel.tone,
      },
      selectedHotel.id,
    );
    toast(
      result.ok
        ? `Tarif de ${selectedHotel.name} mis à jour : ${formatMoney(advice.recommendedPrice)} / nuit.`
        : result.error,
      result.ok ? "success" : "danger",
    );
  };

  return (
    <div className="animate-rise space-y-5">
      <PageHeader
        eyebrow={t("Intelligence")}
        title={t("Copilote Voya")}
        subtitle={t(
          "Analyses et prévisions calculées localement, enrichies par Gemini quand le serveur est configuré.",
        )}
        action={
          <Badge
            tone="brand"
            dot
            className="hidden px-3 py-1.5 text-[11px] sm:inline-flex"
          >
            {t("Local + Gemini")}
          </Badge>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs font-semibold">
            {t(
              provider === "configured"
                ? "Gemini configuré"
                : provider === "off"
                  ? "Gemini non configuré"
                  : provider === "checking"
                    ? "Vérification de Gemini…"
                    : "Serveur IA injoignable",
            )}
          </p>
          <p className="mt-1 text-[11px] leading-6 text-muted">
            {t(
              "Les réponses utilisent le snapshot actuellement affiché. Les prévisions sont des estimations, les encaissements viennent du journal des paiements.",
            )}
          </p>
        </div>
        <Badge
          tone={
            provider === "configured" && user && online ? "success" : "neutral"
          }
        >
          {t(
            !online
              ? "Hors ligne"
              : !user
                ? "Session requise"
                : provider === "configured"
                  ? "IA disponible"
                  : "Calcul local",
          )}
        </Badge>
      </Card>
      {t(
        fallbackReason && (
          <p
            role="status"
            className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900"
          >
            {t(fallbackReason)}
          </p>
        ),
      )}
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        {/* Chat */}
        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <span className="cover-sea grid size-8 place-items-center rounded-xl">
              <Icon name="sparkles" size={16} className="text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-ink">
                {t("Assistant Voya")}
              </p>
              <p className="flex items-center gap-1 text-[9.5px] text-muted">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {t("Local d’abord · Gemini si configuré")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMessages([WELCOME]);
                setSuggestions([
                  "Chiffre d’affaires du mois",
                  "Taux d’occupation",
                  "Prix conseillé",
                ]);
              }}
              className="rounded-lg px-2 py-1 text-[10px] font-medium text-muted transition hover:bg-canvas hover:text-ink"
            >
              {t("Effacer")}
            </button>
          </div>

          <div
            ref={scrollRef}
            className="max-h-[380px] min-h-[240px] space-y-3 overflow-y-auto p-4"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex",
                  message.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "animate-fade max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[12px] leading-relaxed",
                    message.role === "user"
                      ? "rounded-br-md bg-brand-700 text-white"
                      : "rounded-bl-md bg-canvas text-ink-soft",
                  )}
                >
                  <p
                    className={
                      message.role === "assistant" ? "font-medium text-ink" : ""
                    }
                  >
                    {t(message.text)}
                  </p>
                  {t(
                    message.bullets.length > 0 && (
                      <ul className="mt-2 space-y-1.5">
                        {message.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-1.5 text-[11px] leading-snug"
                          >
                            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-500" />
                            <span>{t(bullet)}</span>
                          </li>
                        ))}
                      </ul>
                    ),
                  )}
                  {t(
                    message.role === "assistant" && message.source && (
                      <p className="mt-2 text-[8.5px] font-medium tracking-wide text-muted/70 uppercase">
                        {t(
                          message.source === "workspace"
                            ? "Dossiers de cet espace · données actuelles"
                            : message.source === "gemini"
                              ? "Gemini · agrégats"
                              : "Local · hors ligne",
                        )}
                      </p>
                    ),
                  )}
                  {message.links && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {message.links.map((link) => (
                        <Link
                          key={link.href}
                          href={asRoute(link.href)}
                          className="rounded-lg border border-brand-200 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {t(
              pending && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-canvas px-3.5 py-3">
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.2s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.1s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-400" />
                  </div>
                </div>
              ),
            )}
          </div>

          <div className="border-t border-line p-3">
            <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => ask(suggestion)}
                  disabled={pending}
                  className="h-7 shrink-0 rounded-full bg-white px-2.5 text-[10.5px] font-medium text-ink-soft ring-1 ring-line transition hover:bg-canvas disabled:opacity-50"
                >
                  {t(suggestion)}
                </button>
              ))}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                ask(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t("Posez votre question…")}
                className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink placeholder:text-muted/60 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || pending}
                aria-label={t("Envoyer")}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white transition active:scale-95 disabled:opacity-40"
              >
                <Icon name="send" size={17} />
              </button>
            </form>
          </div>
        </Card>

        {/* Forecast */}
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Occupation prévue · 7 jours")}
              </h2>
              <Badge tone="neutral">
                {formatPercent(
                  forecast.reduce((sum, point) => sum + point.projected, 0) /
                    forecast.length,
                )}
              </Badge>
            </div>
            <div className="mt-3 flex items-end gap-1.5">
              {forecast.map((point) => (
                <div
                  key={point.date}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <span className="text-[8.5px] font-medium text-muted">
                    {Math.round(point.projected * 100)}%
                  </span>
                  <div
                    className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-canvas"
                    title={`${point.date} · ${formatPercent(point.projected)}`}
                  >
                    <div
                      className={cn(
                        "w-full rounded-lg bg-gradient-to-t transition-all",
                        point.projected > 0.85
                          ? "from-red-500 to-coral"
                          : point.projected > 0.6
                            ? "from-amber-500 to-sun"
                            : "from-brand-600 to-brand-400",
                      )}
                      style={{
                        height: `${Math.round(point.projected * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-[8.5px] text-muted capitalize">
                    {t(point.label)}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {t(
                "La projection combine les séjours déjà enregistrés, la saisonnalité et un modèle de pickup.",
              )}
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Revenus · 30 prochains jours")}
            </h2>
            <div className="mt-2 flex items-baseline gap-2">
              <Money
                value={revenue.next30}
                className="text-[24px] font-semibold text-ink"
              />
              <span className="text-[10.5px] text-muted">{t("prévision")}</span>
            </div>
            <Progress
              value={revenue.next30 ? revenue.confirmed / revenue.next30 : 0}
              className="mt-2"
            />
            <div className="mt-2 grid grid-cols-2 gap-2 text-[10.5px]">
              <div className="rounded-lg bg-canvas px-2.5 py-2">
                <p className="text-muted">{t("Déjà confirmé")}</p>
                <Money
                  value={revenue.confirmed}
                  className="font-semibold text-ink"
                />
              </div>
              <div className="rounded-lg bg-brand-50 px-2.5 py-2">
                <p className="text-brand-700">{t("Options converties")}</p>
                <Money
                  value={revenue.expected}
                  className="font-semibold text-brand-900"
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Price advisor */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-xl bg-amber-50 text-amber-600">
              <Icon name="trending-up" size={16} />
            </span>
            <div>
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Conseil tarifaire")}
              </h2>
              <p className="text-[10px] text-muted">
                {t("Tarification dynamique par hôtel")}
              </p>
            </div>
          </div>
          <Select
            value={selectedHotelId}
            onChange={(event) => setHotelId(event.target.value)}
            className="h-9 w-auto min-w-[180px] py-1.5 text-[12px]"
          >
            {activeHotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id}>
                {hotel.name}
              </option>
            ))}
          </Select>
        </div>

        {t(
          advice ? (
            <div className="grid gap-4 p-4 sm:grid-cols-[1fr_1.2fr]">
              <div>
                <p className="text-[10.5px] text-muted">
                  {t("Tarif recommandé")}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <Money
                    value={advice.recommendedPrice}
                    className="text-[28px] font-semibold text-ink"
                  />
                  <span className="text-[10.5px] text-muted">/ nuit</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {t("Actuel")}
                  {formatMoney(advice.currentPrice)}
                  {t(" · fourchette ")}
                  {formatMoney(advice.low)} – {formatMoney(advice.high)}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Progress value={advice.confidence} className="flex-1" />
                  <span className="text-[10px] font-medium text-muted">
                    {formatPercent(advice.confidence)}
                    {t(" indice heuristique")}
                  </span>
                </div>
                <Button
                  size="sm"
                  className="mt-3"
                  icon="check"
                  disabled={advice.recommendedPrice === advice.currentPrice}
                  onClick={applyPrice}
                >
                  {t("Appliquer ce tarif")}
                </Button>
                <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted">
                  {t(
                    "Modifie le tarif public de l’hôtel. Les réservations existantes gardent leur tarif enregistré.",
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
                  {t("Facteurs")}
                </p>
                <ul className="mt-1.5 space-y-1.5">
                  {advice.factors.map((factor) => (
                    <li
                      key={factor.label}
                      className="flex items-center justify-between gap-2 text-[10.5px]"
                    >
                      <span className="min-w-0 truncate text-ink-soft">
                        {t(factor.label)}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 font-semibold",
                          factor.impact >= 0
                            ? "text-emerald-600"
                            : "text-red-500",
                        )}
                      >
                        {t(factor.impact > 0 ? "+" : "")}
                        {t(factor.impact)} %
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="p-4 text-[11.5px] text-muted">
              {t("Aucun hôtel actif à analyser.")}
            </p>
          ),
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Risks */}
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon name="alert" size={15} className="text-amber-600" />
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Annulations à risque")}
              </h2>
            </div>
            <Link
              href="/reservations?status=pending"
              className="text-[10.5px] font-semibold text-brand-700"
            >
              {t("Voir les options")}
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {risks.map(({ booking, risk }) => {
              const client = db.clients.find(
                (item) => item.id === booking.clientId,
              );
              return (
                <Link
                  key={booking.id}
                  href={asRoute(`/reservations/${booking.id}`)}
                  className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2.5 transition hover:bg-brand-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-ink">
                      {clientName(client)}
                    </p>
                    <p className="truncate text-[9.5px] text-muted">
                      {booking.reference} ·{" "}
                      {formatMoney(booking.total - booking.paid)}
                      {t("restant")}
                    </p>
                  </div>
                  <div className="w-20 shrink-0">
                    <Progress
                      value={risk.score / 100}
                      tone={
                        risk.level === "high"
                          ? "coral"
                          : risk.level === "medium"
                            ? "sun"
                            : "brand"
                      }
                      className="h-1"
                    />
                    <p className="mt-0.5 text-right text-[9px] font-semibold text-muted">
                      {t(risk.score)} %
                    </p>
                  </div>
                </Link>
              );
            })}
            {t(
              risks.length === 0 && (
                <p className="text-[11px] text-muted">
                  {t("Aucun séjour à risque détecté.")}
                </p>
              ),
            )}
          </div>
        </Card>

        {/* Insights */}
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon name="sparkles" size={15} className="text-brand-700" />
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Signaux du copilote")}
              </h2>
            </div>
            <Badge tone="brand">{t(insights.length)}</Badge>
          </div>
          <div className="mt-3 space-y-2">
            {insights.map((insight) => (
              <Link
                key={insight.id}
                href={asRoute(insight.href)}
                className="flex items-start gap-2.5 rounded-xl px-1 py-1.5 transition hover:bg-canvas"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg",
                    insight.tone === "danger"
                      ? "bg-red-50 text-red-600"
                      : insight.tone === "warning"
                        ? "bg-amber-50 text-amber-600"
                        : insight.tone === "info"
                          ? "bg-sky-50 text-sky-600"
                          : "bg-brand-50 text-brand-700",
                  )}
                >
                  <Icon
                    name={
                      insight.id === "overdue"
                        ? "alert"
                        : insight.id === "pending"
                          ? "clock"
                          : "info"
                    }
                    size={12}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-ink">
                    {t(insight.title)}
                  </p>
                  <p className="text-[10px] leading-snug text-muted">
                    {t(insight.description)}
                  </p>
                </div>
                <Icon
                  name="chevron-right"
                  size={12}
                  className="mt-1 shrink-0 text-muted"
                />
              </Link>
            ))}
            {t(
              insights.length === 0 && (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700">
                  {t("Aucun signal critique : tout est sous contrôle.")}
                </p>
              ),
            )}
          </div>
        </Card>
      </div>

      <Card className="flex flex-col items-start justify-between gap-3 border-brand-100 bg-brand-50/60 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <Icon
            name="info"
            size={16}
            className="mt-0.5 shrink-0 text-brand-700"
          />
          <div>
            <p className="text-[12px] font-semibold text-ink">
              {t("Comment ça marche ?")}
            </p>
            <p className="mt-0.5 max-w-2xl text-[10.5px] leading-relaxed text-muted">
              {t(
                "Les scores, prévisions et tarifs restent des heuristiques déterministes calculées dans le navigateur (saisonnalité, occupation, historique, politique d’annulation). Si Gemini est configuré et que vous êtes connecté, seuls des agrégats sont envoyés au serveur pour reformuler la réponse ; sinon le copilote fonctionne hors ligne.",
              )}
            </p>
          </div>
        </div>
        <LinkButton
          href="/settings"
          variant="outline"
          size="sm"
          icon="settings"
        >
          {t("Réglages")}
        </LinkButton>
      </Card>

      <p className="text-center text-[10px] text-muted">
        {t(db.bookings.filter(isBookingActive).length)}
        {t("séjours actifs analysés · identifiants connus masqués")}
      </p>
    </div>
  );
}
