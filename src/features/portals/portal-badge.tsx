"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { importJWK, jwtVerify, type JWK } from "jose";
import { Button, Card, Field, Textarea } from "@/components/ui";
import type { AuthUser } from "@/lib/auth";
import type { Badge, Departure } from "@/lib/portals";
import { formatDate } from "@/lib/format";
import { portalCacheKey, portalRequest, PortalRequestError, readPortalCache, writePortalCache } from "./portal-client";

export function PortalBadge({ user, pilgrimId }: { user: AuthUser; pilgrimId: string }) {
  const key = portalCacheKey(user) + ":badge:" + pilgrimId;
  const [view, setView] = useState<{ badge?: Badge; qr?: string; error?: string; offline?: boolean }>({});
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { badge } = await portalRequest<{ badge: Badge }>("/api/umrah/badges?pilgrimId=" + encodeURIComponent(pilgrimId));
        if (!active) return;
        const qr = await QRCode.toDataURL(badge.token, { width: 300, margin: 3, errorCorrectionLevel: "M" });
        if (!active) return;
        writePortalCache(key, { ...badge, emergencyContact: undefined });
        setView({ badge, qr });
      } catch (error) {
        if (!active) return;
        if (error instanceof PortalRequestError && [401, 403, 404, 409].includes(error.status)) writePortalCache(key, null);
        const badge = !navigator.onLine ? readPortalCache<Badge>(key) : null;
        if (badge && Date.parse(badge.expiresAt) > Date.now()) {
          const qr = await QRCode.toDataURL(badge.token, { width: 300, margin: 3 });
          if (active) setView({ badge, qr, offline: true });
        } else setView({ error: error instanceof Error ? error.message : "Badge indisponible." });
      }
    };
    void load();
    window.addEventListener("online", load);
    return () => { active = false; window.removeEventListener("online", load); };
  }, [key, pilgrimId]);

  const badge = view.badge;
  if (!badge) return <Card className="p-5"><p role="status">{view.error ?? "Chargement du badge…"}</p></Card>;
  return <Card className="portal-badge mx-auto max-w-md space-y-3 p-6">
    <p className="font-bold text-brand-700">VoyaPro · Badge Omra</p>
    <h2 className="text-2xl font-semibold">{badge.name}</h2>
    <p>Groupe {badge.reference}</p>
    <p>{formatDate(badge.departureDate)} – {formatDate(badge.returnDate)}</p>
    <p>{badge.makkahHotel} · {badge.madinahHotel}</p>
    {badge.emergencyContact && <p>Urgence : {badge.emergencyContact}</p>}
    {view.qr && <Image src={view.qr} unoptimized alt="Code QR signé du badge" width={240} height={240} />}
    {view.offline && <p className="text-sm text-muted">Copie hors ligne. La validité actuelle se vérifie en ligne.</p>}
    <Button className="no-print" onClick={() => window.print()}>Imprimer / enregistrer en PDF</Button>
  </Card>;
}

export function BadgeVerifier({ user, departures }: { user: AuthUser; departures: Departure[] }) {
  const key = portalCacheKey(user) + ":badge-public-key";
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  async function readImage(file: File) {
    const Detector = (window as Window & {
      BarcodeDetector?: new (options: { formats: string[] }) => {
        detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]>;
      };
    }).BarcodeDetector;
    try {
      if (!Detector) throw new Error("Lecture d’image indisponible dans ce navigateur. Collez le contenu du code QR.");
      if (file.size > 8_000_000) throw new Error("Choisissez une image de moins de 8 Mo.");
      const bitmap = await createImageBitmap(file);
      try {
        const [code] = await new Detector({ formats: ["qr_code"] }).detect(bitmap);
        if (!code) throw new Error("Aucun code QR trouvé.");
        setToken(code.rawValue);
        setMessage("Code lu. Appuyez sur Vérifier.");
        setError(false);
      } finally { bitmap.close(); }
    } catch (error) {
      setError(true);
      setMessage(error instanceof Error ? error.message : "Image illisible.");
    }
  }
  useEffect(() => {
    portalRequest<{ key: JWK }>("/api/umrah/badges/verify").then(data => writePortalCache(key, data.key)).catch(() => {});
  }, [key]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(false);
    try {
      if (navigator.onLine) {
        const result = await portalRequest<{ name: string; reference: string }>("/api/umrah/badges/verify", "POST", { token: token.trim() });
        setMessage(`Badge actif · ${result.name} · ${result.reference}`);
      } else {
        const jwk = readPortalCache<JWK>(key);
        if (!jwk) throw new Error("Connectez-vous pour télécharger la clé de vérification.");
        const { payload } = await jwtVerify(token.trim(), await importJWK(jwk, "ES256"), { algorithms: ["ES256"], issuer: "voyapro-umrah" });
        if (payload.tenantId !== user.tenantId || !departures.some(row => row.id === payload.departureId && row.status !== "cancelled"))
          throw new Error("Badge hors de vos départs.");
        setMessage(`Signature valide · groupe ${String(payload.groupCode)}. Révocation à vérifier en ligne.`);
      }
    } catch (error) {
      setError(true);
      setMessage(error instanceof PortalRequestError || error instanceof Error && error.name === "Error" ? error.message : "Signature invalide ou badge expiré.");
    }
  }

  return <Card className="space-y-3 p-5">
    <h2 className="font-semibold">Vérifier un badge</h2>
    <Field label="Image du code QR">
      <input type="file" accept="image/*" className="block max-w-full text-sm" onChange={event => {
        const file = event.target.files?.[0];
        if (file) void readImage(file);
      }} />
    </Field>
    <form onSubmit={verify} className="space-y-2">
      <Field label="Contenu du code QR" hint="Scannez le badge avec votre lecteur QR et collez le code obtenu."><Textarea value={token} required maxLength={2000} onChange={event => setToken(event.target.value)} /></Field>
      <Button type="submit">Vérifier</Button>
    </form>
    {message && <p role={error ? "alert" : "status"} className={error ? "text-sm text-red-700" : "text-sm text-brand-800"}>{message}</p>}
  </Card>;
}
