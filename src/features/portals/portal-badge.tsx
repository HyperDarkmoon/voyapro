"use client";


import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { importJWK, jwtVerify, type JWK } from "jose";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { Badge, Button, Card, Field, LinkButton, asRoute, Textarea } from "@/components/ui";
import { Icon } from "@/components/icons";
import { PortalHeader } from "./portal-ui";
import type { AuthUser } from "@/lib/auth";
import type { Badge as BadgeRecord, Departure } from "@/lib/portals";
import { formatDate } from "@/lib/format";
import {
  portalCacheKey,
  portalRequest,
  PortalRequestError,
  readPortalCache,
  writePortalCache,
} from "./portal-client";

export function PortalBadge({
  user,
  pilgrimId,
}: {
  user: AuthUser;
  pilgrimId: string;
}) {
  useLanguage();
  const key = portalCacheKey(user) + ":badge:" + pilgrimId;
  const [view, setView] = useState<{
    badge?: BadgeRecord;
    qr?: string;
    error?: string;
    offline?: boolean;
  }>({});
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { badge } = await portalRequest<{ badge: BadgeRecord }>(
          "/api/umrah/badges?pilgrimId=" + encodeURIComponent(pilgrimId),
        );
        if (!active) return;
        const qr = await QRCode.toDataURL(badge.token, {
          width: 300,
          margin: 3,
          errorCorrectionLevel: "M",
        });
        if (!active) return;
        writePortalCache(key, { ...badge, emergencyContact: undefined });
        setView({ badge, qr });
      } catch (error) {
        if (!active) return;
        if (
          error instanceof PortalRequestError &&
          [401, 403, 404, 409].includes(error.status)
        )
          writePortalCache(key, null);
        const badge = !navigator.onLine
          ? readPortalCache<BadgeRecord>(key)
          : null;
        if (badge && Date.parse(badge.expiresAt) > Date.now()) {
          const qr = await QRCode.toDataURL(badge.token, {
            width: 300,
            margin: 3,
          });
          if (active) setView({ badge, qr, offline: true });
        } else
          setView({
            error:
              error instanceof Error ? error.message : t("Badge indisponible."),
          });
      }
    };
    void load();
    window.addEventListener("online", load);
    return () => {
      active = false;
      window.removeEventListener("online", load);
    };
  }, [key, pilgrimId]);

  const badge = view.badge;
  if (!badge)
    return (
      <div className="mx-auto max-w-md space-y-4">
        <PortalHeader
          eyebrow={user.role === "pilgrim" ? t("Mon Omra") : t("Espace accompagnateur")}
          title={t("Mon badge Omra")}
          subtitle={t("Présentez ce badge à votre accompagnateur.")}
        />
        <Card className="space-y-3 p-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
            <Icon name="shield" size={22} />
          </span>
          <p role="status" className="text-[12.5px] leading-relaxed text-muted">
            {t(view.error ?? t("Chargement du badge…"))}
          </p>
          <LinkButton
            href={asRoute(user.role === "pilgrim" ? "/pilgrim" : "/guide")}
            size="sm"
            variant="secondary"
            icon="chevron-left"
          >
            {t("Retour au tableau de bord")}
          </LinkButton>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-md space-y-3">
      <Card className="portal-badge print-sheet overflow-hidden">
        <div className="cover-night relative overflow-hidden p-5 text-white sm:p-6">
          <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-white/60 uppercase">
                {t("VoyaPro · Badge Omra")}
              </p>
              <Badge tone="success" dot className="bg-white/10 text-white ring-white/20">
                {t("Badge actif")}
              </Badge>
            </div>
            <p className="mt-2 text-[24px] leading-tight font-semibold tracking-[-0.03em]">
              {badge.name}
            </p>
            <p className="mt-1 text-[12px] text-white/65">
              {t("Groupe")} {badge.reference} · {formatDate(badge.departureDate)} –{" "}
              {formatDate(badge.returnDate)}
            </p>
          </div>
        </div>

        <div className="space-y-4 bg-white p-5">
          <div className="flex items-center justify-center rounded-2xl bg-canvas p-4 ring-1 ring-line">
            {t(view.qr ? (
              <Image
                src={view.qr}
                unoptimized
                alt={t("Code QR signé du badge")}
                width={240}
                height={240}
                className="size-[210px] rounded-lg"
              />
            ) : (
              <div className="grid size-[210px] place-items-center text-[11px] text-muted">
                {t("Chargement…")}
              </div>
            ))}
          </div>

          <div className="grid gap-2 text-[11.5px]">
            <div className="flex items-center gap-2 rounded-xl bg-canvas p-2.5">
              <Icon name="map-pin" size={14} className="shrink-0 text-brand-700" />
              <span className="min-w-0 flex-1 truncate text-ink">
                {t(badge.makkahHotel || t("La Mecque"))}
              </span>
              <span className="text-[10px] text-muted">{t("La Mecque")}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-canvas p-2.5">
              <Icon name="map-pin" size={14} className="shrink-0 text-brand-700" />
              <span className="min-w-0 flex-1 truncate text-ink">
                {t(badge.madinahHotel || t("Médine"))}
              </span>
              <span className="text-[10px] text-muted">{t("Médine")}</span>
            </div>
            {t(badge.emergencyContact && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-amber-800 ring-1 ring-amber-100">
                <Icon name="phone" size={14} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  {t("Urgence")} · {t(badge.emergencyContact)}
                </span>
              </div>
            ))}
          </div>

          <p className="text-center text-[10.5px] leading-relaxed text-muted">
            {t("Présentez ce badge à votre accompagnateur.")}
          </p>

          {t(view.offline && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-700 ring-1 ring-amber-200">
              {t("Copie hors ligne. La validité actuelle se vérifie en ligne.")}
            </p>
          ))}

          <Button
            className="no-print w-full"
            onClick={() => window.print()}
            icon="printer"
          >
            {t("Imprimer / enregistrer en PDF")}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function BadgeVerifier({
  user,
  departures,
}: {
  user: AuthUser;
  departures: Departure[];
}) {
  useLanguage();
  const key = portalCacheKey(user) + ":badge-public-key";
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function readImage(file: File) {
    const Detector = (
      window as Window & {
        BarcodeDetector?: new (options: { formats: string[] }) => {
          detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
    try {
      if (!Detector)
        throw new Error(
          t("Lecture d’image indisponible dans ce navigateur. Collez le contenu du code QR."),
        );
      if (file.size > 8_000_000)
        throw new Error(t("Choisissez une image de moins de 8 Mo."));
      const bitmap = await createImageBitmap(file);
      try {
        const [code] = await new Detector({ formats: ["qr_code"] }).detect(
          bitmap,
        );
        if (!code) throw new Error(t("Aucun code QR trouvé."));
        setToken(code.rawValue);
        setMessage(t("Code lu. Appuyez sur Vérifier."));
        setError(false);
      } finally {
        bitmap.close();
      }
    } catch (error) {
      setError(true);
      setMessage(
        error instanceof Error ? error.message : t("Image illisible."),
      );
    }
  }

  useEffect(() => {
    portalRequest<{ key: JWK }>("/api/umrah/badges/verify")
      .then((data) => writePortalCache(key, data.key))
      .catch(() => {});
  }, [key]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(false);
    try {
      if (navigator.onLine) {
        const result = await portalRequest<{ name: string; reference: string }>(
          "/api/umrah/badges/verify",
          "POST",
          { token: token.trim() },
        );
        setMessage(
          `${t("Badge actif")} · ${result.name} · ${result.reference}`,
        );
      } else {
        const jwk = readPortalCache<JWK>(key);
        if (!jwk)
          throw new Error(
            t("Connectez-vous pour télécharger la clé de vérification."),
          );
        const { payload } = await jwtVerify(
          token.trim(),
          await importJWK(jwk, "ES256"),
          { algorithms: ["ES256"], issuer: "voyapro-umrah" },
        );
        if (
          payload.tenantId !== user.tenantId ||
          !departures.some(
            (row) =>
              row.id === payload.departureId && row.status !== "cancelled",
          )
        )
          throw new Error(t("Badge hors de vos départs."));
        setMessage(
          `${t("Signature valide")} · ${t("groupe")} ${String(payload.groupCode)}. ${t("Révocation à vérifier en ligne.")}`,
        );
      }
    } catch (error) {
      setError(true);
      setMessage(
        error instanceof PortalRequestError ||
          (error instanceof Error && error.name === "Error")
          ? error.message
          : t("Signature invalide ou badge expiré."),
      );
    }
  }

  return (
    <div className="animate-rise space-y-4">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
          {t("Espace accompagnateur")}
        </p>
        <h1 className="mt-1 text-[25px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[30px]">
          {t("Vérifier un badge Omra")}
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          {t("Scannez ou collez le code du badge pour vérifier sa validité.")}
        </p>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <Icon name="shield" size={19} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-ink">
              {t("Vérification hors ligne")}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {t(
                "La clé publique est mise en cache pour contrôler la signature sans réseau. La révocation exige une connexion.",
              )}
            </p>
          </div>
        </div>

        <Field label={t("Image du code QR")} htmlFor="badge-image">
          <input
            id="badge-image"
            type="file"
            accept="image/*"
            className="block max-w-full text-[12px] text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-[11.5px] file:font-semibold file:text-brand-700"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readImage(file);
            }}
          />
        </Field>

        <form onSubmit={verify} className="space-y-3">
          <Field
            label={t("Contenu du code QR")}
            htmlFor="badge-token"
            hint={t(
              "Scannez le badge avec votre lecteur QR et collez le code obtenu.",
            )}
          >
            <Textarea
              id="badge-token"
              value={token}
              required
              maxLength={2000}
              onChange={(event) => setToken(event.target.value)}
            />
          </Field>
          <Button type="submit" icon="shield">
            {t("Vérifier")}
          </Button>
        </form>

        {t(message && (
          <p
            role={error ? "alert" : "status"}
            className={
              error
                ? "rounded-xl bg-red-50 px-3 py-2 text-[11.5px] text-red-700 ring-1 ring-red-200"
                : "rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-700 ring-1 ring-emerald-200"
            }
          >
            {t(message)}
          </p>
        ))}
      </Card>
    </div>
  );
}
