"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { asRoute, Avatar, Button, Card, Field, Input, Money, PageHeader, useToast } from "@/components/ui";
import { formatDate, toISODate } from "@/lib/format";
import { CHECKLIST, type Departure } from "@/lib/portals";
import { portalCacheKey, portalRequest, readPortalCache, writePortalCache, usePortalData, type PortalData } from "./portal-client";
import { PortalBadge, BadgeVerifier } from "./portal-badge";
import { PortalChat } from "./portal-chat";
import type { AuthUser } from "@/lib/auth";

const titles = { guide: "Espace accompagnateur", pilgrim: "Mon Omra", client: "Mes voyages", partnerships: "Espace partenaire" };
const labels: Record<string, string> = {
  draft: "Brouillon", confirmed: "Confirmé", travelling: "En voyage", completed: "Terminé", cancelled: "Annulé",
  pending: "En attente", approved: "Approuvé", rejected: "Refusé", checked_in: "Arrivé", checked_out: "Terminé",
  no_show: "Absent", paid: "Payé", sent: "Envoyée", overdue: "En retard", refunded: "Remboursé",
};
const tabs = {
  guide: [["/guide", "Départs"], ["/guide/chat", "Messages"], ["/guide/verify", "Vérifier un badge"]],
  pilgrim: [["/pilgrim", "Départ"], ["/pilgrim/checklist", "Checklist"], ["/pilgrim/badge", "Badge"], ["/pilgrim/guide", "Accompagnateur"], ["/pilgrim/chat", "Messages"], ["/pilgrim/profile", "Profil"]],
  client: [["/client", "Voyages"], ["/client/profile", "Profil"]],
  partnerships: [["/business", "Agence"], ["/business/commissions", "Commissions"]],
} as const;

function PortalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={asRoute(href)} className="inline-flex rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50">{children}</Link>;
}

function DepartureCard({ departure, today = false }: { departure: Departure; today?: boolean }) {
  const schedule = departure.schedule.filter(item => !today || item.date === toISODate(new Date())).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return <Card className="space-y-3 p-5">
    <h2 className="font-semibold">{departure.reference} · {departure.packageName}</h2>
    <p className="text-sm">{formatDate(departure.departureDate)} – {formatDate(departure.returnDate)} · {labels[departure.status]}</p>
    <dl className="grid gap-2 text-sm sm:grid-cols-3">
      <div><dt className="text-muted">La Mecque</dt><dd>{departure.makkahHotel || "À confirmer"}</dd></div>
      <div><dt className="text-muted">Médine</dt><dd>{departure.madinahHotel || "À confirmer"}</dd></div>
      <div><dt className="text-muted">Transport</dt><dd>{departure.transport || "À confirmer"}</dd></div>
    </dl>
    <h3 className="text-sm font-semibold">{today ? "Programme du jour" : "Programme"}</h3>
    {schedule.length ? <ul className="space-y-1 text-sm">{schedule.map((item, index) => <li key={index}>{formatDate(item.date)} · {item.time} · {item.title}</li>)}</ul> : <p className="text-sm text-muted">Aucune activité prévue.</p>}
  </Card>;
}

function Profile({ user, data, refresh }: { user: AuthUser; data?: PortalData; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function save(event: FormEvent<HTMLFormElement>, action: "password" | "emergency") {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    try {
      await portalRequest("/api/portals/profile", "PATCH", { action, ...Object.fromEntries(fields) });
      if (action === "password") form.reset();
      refresh();
      toast("Profil mis à jour.", "success");
    } catch (error) { toast(error instanceof Error ? error.message : "Modification impossible.", "danger"); }
    finally { setBusy(false); }
  }
  return <Card className="space-y-4 p-5">
    <h2 className="font-semibold">Mon profil</h2>
    <div className="flex items-center gap-3"><Avatar name={user.name} photo={user.avatar} /><p>{user.name} · {user.email}</p></div>
    {data?.profile && <form className="space-y-3" onSubmit={event => void save(event, "emergency")}>
      <p className="text-sm">Passeport : {data.profile.passport || "À renseigner auprès de l’agence"}</p>
      <p className="text-sm">Visa : {data.profile.visa || "À renseigner auprès de l’agence"}</p>
      <Field label="Contact d’urgence"><Input name="contact" defaultValue={data.profile.emergencyContact} maxLength={200} /></Field>
      <Button type="submit" disabled={busy}>Enregistrer le contact</Button>
    </form>}
    <form className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2" onSubmit={event => void save(event, "password")}>
      <Field label="Mot de passe actuel"><Input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label="Nouveau mot de passe" hint="8 caractères, avec une lettre et un chiffre"><Input name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
      <div><Button type="submit" disabled={busy}>Changer le mot de passe</Button></div>
    </form>
  </Card>;
}

export function PortalHome({ portal }: { portal: keyof typeof titles }) {
  const { user } = useAuth();
  return user?.role === portal ? <PortalContent key={portalCacheKey(user)} user={user} portal={portal} /> : null;
}

function PortalContent({ user, portal }: { user: AuthUser; portal: keyof typeof titles }) {
  const [revision, setRevision] = useState(0);
  const view = usePortalData(user, revision);
  const data = view?.data;
  const path = usePathname();
  const [, , section, id] = (path === "/offline-app" && typeof window !== "undefined" ? window.location.pathname : path).split("/");
  const departures = data?.departures ?? [];
  const departure = section === "departures" ? departures.find(row => row.id === id) : departures[0];
  const roster = data?.roster?.filter(row => row.departureId === departure?.id) ?? [];
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const refresh = () => setRevision(value => value + 1);
  const checklistKey = portalCacheKey(user) + ":checklist:" + (departure?.id ?? "");
  const departureId = departure?.id;
  const [queued, setQueued] = useState<{ key: string; items: Record<string, boolean> }>();

  useEffect(() => {
    if (portal !== "pilgrim" || !departureId) return;
    let active = true, sending = false;
    const flush = async () => {
      const items = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
      setQueued({ key: checklistKey, items });
      if (sending || !navigator.onLine || !Object.keys(items).length) return;
      sending = true;
      try {
        while (active) {
          const queue = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
          const next = Object.entries(queue)[0];
          if (!next) break;
          const [item, done] = next;
          await portalRequest("/api/portals/checklist", "PATCH", { departureId, item, done });
          const latest = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
          if (latest[item] === done) delete latest[item];
          writePortalCache(checklistKey, latest);
          if (readPortalCache<Record<string, boolean>>(checklistKey)?.[item] === done)
            throw new Error("Impossible de mettre à jour la file d’attente locale.");
        }
        if (active) setRevision(value => value + 1);
      } catch (error) {
        if (active) toast(error instanceof Error ? error.message : "Checklist en attente.", "warning");
      } finally {
        sending = false;
        if (active) setQueued({ key: checklistKey, items: readPortalCache<Record<string, boolean>>(checklistKey) ?? {} });
      }
    };
    const start = window.setTimeout(flush, 0);
    window.addEventListener("online", flush);
    window.addEventListener("voyapro:checklist", flush);
    return () => {
      active = false;
      clearTimeout(start);
      window.removeEventListener("online", flush);
      window.removeEventListener("voyapro:checklist", flush);
    };
  }, [checklistKey, departureId, portal, toast]);

  useEffect(() => {
    if (portal !== "client") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("stripe") !== "success") return;
    const session = url.searchParams.get("session_id");
    if (!session) return;
    portalRequest<{ paymentStatus: string }>("/api/payments/checkout?sessionId=" + encodeURIComponent(session)).then(result => {
      toast(result.paymentStatus === "paid" ? "Paiement enregistré." : "Paiement en attente.", "info");
      url.searchParams.delete("stripe");
      url.searchParams.delete("session_id");
      history.replaceState(history.state, "", url);
      setRevision(value => value + 1);
    }).catch(error => toast(error instanceof Error ? error.message : "Confirmation indisponible.", "danger"));
  }, [portal, toast]);

  function toggle(item: string, done: boolean) {
    const next = { ...(readPortalCache<Record<string, boolean>>(checklistKey) ?? {}), [item]: done };
    writePortalCache(checklistKey, next);
    if (readPortalCache<Record<string, boolean>>(checklistKey)?.[item] !== done) {
      toast("Stockage indisponible. Étape non enregistrée.", "danger");
      return;
    }
    setQueued({ key: checklistKey, items: next });
    window.dispatchEvent(new Event("voyapro:checklist"));
  }

  async function pay(bookingId: string) {
    setBusy(true);
    try {
      const { url } = await portalRequest<{ url: string }>("/api/payments/checkout", "POST", { bookingId });
      window.location.assign(url);
    } catch (error) { toast(error instanceof Error ? error.message : "Paiement indisponible.", "danger"); setBusy(false); }
  }

  const trips = data?.trips ?? [];
  const trip = trips.find(row => row.id === id);
  const due = trips.reduce((sum, row) => sum + Math.max(0, row.total - row.paid), 0);
  const commission = (data?.agency?.commissionRate ?? 0);
  const eligibleTrips = trips.filter(row => !["cancelled", "no_show"].includes(row.status));
  const booked = eligibleTrips.reduce((sum, row) => sum + row.total, 0);

  return <div className="space-y-5">
    <div className="no-print space-y-3">
      <PageHeader eyebrow="VoyaPro" title={titles[portal]} subtitle={user.name} />
      <nav className="flex flex-wrap gap-2" aria-label="Navigation du portail">{tabs[portal].map(([href, label]) => <PortalLink key={href} href={href}>{label}</PortalLink>)}</nav>
      {view?.offline && <p role="status" className="text-sm text-muted">Dernière copie enregistrée sur cet appareil.</p>}
      {view?.error && <p role="alert" className="text-sm text-muted">{view.error}</p>}
      {!view && <p role="status">Chargement…</p>}
    </div>
    {section === "chat" && <PortalChat user={user} />}
    {section === "profile" && <Profile user={user} data={data} refresh={refresh} />}
    {portal === "guide" && <>
      {!section && (departures.length ? departures.map(row => <div key={row.id} className="space-y-2">
        <DepartureCard departure={row} today /><PortalLink href={`/guide/departures/${row.id}`}>Voir le groupe</PortalLink>
      </div>) : data && <Card className="p-5">Aucun départ attribué.</Card>)}
      {section === "departures" && (departure ? <>
        <DepartureCard departure={departure} />
        <Card className="space-y-3 p-5"><h2 className="font-semibold">Pèlerins · {roster.length}</h2>
          {roster.map(row => <div key={row.userId} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div><p className="font-semibold">{row.name} · {row.reference}</p>
              <p className="text-sm text-muted">{labels[row.status]} · Visa {labels[row.visaStatus]} · Permis {labels[row.permitStatus]}</p>
              <p className="text-sm text-muted">Préparation : {Object.values(row.items).filter(Boolean).length}/{Object.keys(CHECKLIST).length}</p>
            </div>
            <PortalLink href={`/guide/badges/${row.userId}`}>Badge</PortalLink>
          </div>)}
        </Card>
      </> : data && <Card className="p-5">Ce départ ne figure pas dans vos affectations.</Card>)}
      {section === "badges" && id && <PortalBadge user={user} pilgrimId={id} />}
      {section === "verify" && <BadgeVerifier user={user} departures={departures} />}
    </>}
    {portal === "pilgrim" && <>
      {!section && (departure ? <>
        <DepartureCard departure={departure} />
        <Card className="space-y-3 p-5">
          <p className="font-semibold">{departure.departureDate > toISODate(new Date()) ? `Départ dans ${Math.ceil((Date.parse(departure.departureDate) - Date.parse(toISODate(new Date()))) / 86400000)} jours` : "Votre séjour Omra"}</p>
          <p>Étapes terminées : {Object.values(roster[0]?.items ?? {}).filter(Boolean).length}/{Object.keys(CHECKLIST).length}</p>
          <p>Prochaine étape : {Object.entries(CHECKLIST).find(([item]) => !roster[0]?.items[item])?.[1] ?? "Préparation terminée"}</p>
          <PortalLink href="/pilgrim/checklist">Ouvrir ma checklist</PortalLink>
        </Card>
      </> : data && <Card className="p-5">Votre agence doit encore attribuer votre départ.</Card>)}
      {section === "checklist" && <Card className="space-y-3 p-5">
        {queued?.key === checklistKey && Object.keys(queued.items).length > 0 && <p role="status" className="text-sm text-muted">Modifications en attente de synchronisation.</p>}
        <h2 className="font-semibold">Ma préparation</h2>
        {departure ? Object.entries(CHECKLIST).map(([item, label]) => <label key={item} className="flex items-center gap-3 rounded-xl bg-canvas p-3">
          <input type="checkbox" className="size-5 accent-brand-700" checked={!!((queued?.key === checklistKey ? queued.items[item] : undefined) ?? roster[0]?.items[item])} disabled={departure.status === "cancelled"} onChange={event => toggle(item, event.target.checked)} />{label}
        </label>) : <p>Aucun départ attribué.</p>}
      </Card>}
      {section === "badge" && <PortalBadge user={user} pilgrimId={user.id} />}
      {section === "guide" && <Card className="space-y-3 p-5"><h2 className="font-semibold">Mon accompagnateur</h2>
        {data?.guide ? <p>{data.guide.name} · <a className="underline" href={`mailto:${data.guide.email}`}>{data.guide.email}</a></p> : <p>Aucun accompagnateur attribué.</p>}
        <PortalLink href="/pilgrim/chat">Ouvrir les messages</PortalLink>
      </Card>}
    </>}
    {portal === "partnerships" && data && (data.agency ? <>
      <Card className="space-y-3 p-5"><h2 className="font-semibold">{data.agency.name}</h2>
        <p>{eligibleTrips.length} séjours · Montant réservé <Money value={booked} /> · Commission estimée <Money value={booked * commission} /></p>
        <p className="text-sm text-muted">Commission estimée au taux de l’agence. Suivez les règlements dans le relevé.</p>
        <PortalLink href={`/business/agencies/${data.agency.id}`}>Relevé et clients</PortalLink>
      </Card>
      {(section === "commissions" || section === "agencies" && id === data.agency.id) && <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{section === "commissions" ? "Détail des commissions" : "Relevé de l’agence"}</h2>
        {eligibleTrips.map(row => <div key={row.id} className="flex flex-wrap gap-3 border-t border-line pt-2 text-sm"><strong>{row.reference}</strong><span>Réservé <Money value={row.total} /></span><span>Réglé <Money value={row.paid} /></span><span>Commission <Money value={row.total * commission} /></span><span>{data.payouts?.some(payout => payout.bookingId === row.id) ? "Réglée" : "À régler"}</span></div>)}
        {data.payouts?.map(row => <p key={row.bookingId} className="text-sm">Règlement du {formatDate(row.paidAt)} · <Money value={row.amount} /></p>)}
        {section === "agencies" && <><h3 className="font-semibold">Clients rattachés</h3><ul>{data.clients?.map(row => <li key={row.id}>{row.name}</li>)}</ul></>}
      </Card>}
      {section === "agencies" && id !== data.agency.id && <Card className="p-5">Agence inaccessible.</Card>}
    </> : <Card className="p-5">Aucune agence attribuée à ce compte.</Card>)}
    {portal === "client" && data && <>
      {!section && <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Mes séjours</h2>
        {data.client ? <p>Solde des réservations : <Money value={due} /></p> : <p>Votre agence doit encore relier votre fiche client.</p>}
        {trips.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
          <span>{row.reference} · {row.hotel} · {formatDate(row.checkIn)}</span><PortalLink href={`/client/trips/${row.id}`}>Voir le séjour</PortalLink>
        </div>)}
      </Card>}
      {section === "trips" && (trip ? <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{trip.reference} · {trip.hotel}</h2>
        <p>{formatDate(trip.checkIn)} – {formatDate(trip.checkOut)} · {labels[trip.status]}</p>
        <p>Total <Money value={trip.total} /> · Réglé <Money value={trip.paid} /></p>
        <h3 className="font-semibold">Factures</h3>
        {trip.invoice.length ? trip.invoice.map(invoice => <p key={invoice.number}>{invoice.number} · {labels[invoice.status]} · <Money value={invoice.total} /> · Échéance {formatDate(invoice.dueAt)}</p>) : <p className="text-muted">Aucune facture publiée.</p>}
        <h3 className="font-semibold">Paiements</h3>
        {data.payments?.filter(row => row.bookingId === trip.id).map(row => <p key={row.reference}>{row.reference} · {labels[row.status]} · <Money value={row.amount} /></p>)}
        <div className="no-print flex gap-2">
          <Button variant="secondary" onClick={() => window.print()}>Imprimer le relevé</Button>
          {trip.total > trip.paid && !["cancelled", "no_show"].includes(trip.status) && <Button disabled={busy || view?.offline} onClick={() => void pay(trip.id)}>Payer le solde</Button>}
        </div>
      </Card> : <Card className="p-5">Ce séjour n’est pas rattaché à votre compte.</Card>)}
    </>}
  </div>;
}
